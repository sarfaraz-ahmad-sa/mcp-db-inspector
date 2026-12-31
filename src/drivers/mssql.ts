import sql from 'mssql';
import type { ColumnInfo, ColumnMatch, DatabaseDriver, DriverInfo, IndexInfo, RelationshipInfo, TableInfo } from '../types.js';
import type { DbConfig } from '../config.js';

/** SQL Server driver. Every query is a fixed read-only catalogue query; user input is only ever bound as a parameter. */
export class MssqlDriver implements DatabaseDriver {
  readonly name = 'mssql';
  private pool: sql.ConnectionPool | null = null;
  constructor(private readonly cfg: DbConfig) {}

  private async connect(): Promise<sql.ConnectionPool> {
    if (this.pool) return this.pool;
    const pool = new sql.ConnectionPool({
      server: this.cfg.host!,
      port: this.cfg.port,
      database: this.cfg.database,
      user: this.cfg.user,
      password: this.cfg.password,
      options: { encrypt: this.cfg.encrypt ?? true, trustServerCertificate: this.cfg.trustServerCertificate ?? false },
      requestTimeout: this.cfg.timeoutMs ?? 15000,
      connectionTimeout: this.cfg.timeoutMs ?? 15000,
    });
    await pool.connect();
    this.pool = pool;
    return pool;
  }

  private async query<T>(text: string, params: Record<string, unknown> = {}): Promise<T[]> {
    const pool = await this.connect();
    const req = pool.request();
    for (const [key, value] of Object.entries(params)) req.input(key, value);
    const result = await req.query<T>(text);
    return result.recordset;
  }

  async info(): Promise<DriverInfo> {
    const rows = await this.query<{ version: string; database: string; productVersion: string }>(
      "SELECT CAST(@@VERSION AS nvarchar(400)) AS version, DB_NAME() AS database, CAST(SERVERPROPERTY('ProductVersion') AS nvarchar(50)) AS productVersion"
    );
    const r = rows[0];
    return { product: `Microsoft SQL Server ${r?.productVersion ?? ''}`.trim(), version: r?.version ?? '', database: r?.database ?? '' };
  }

  async listTables(includeViews: boolean): Promise<TableInfo[]> {
    const types = includeViews ? "('U','V')" : "('U')";
    const rows = await this.query<{ schema: string; name: string; type: 'table' | 'view'; estimatedRows: number | null }>(
      `SELECT s.name AS [schema], o.name AS [name], CASE WHEN o.type = 'V' THEN 'view' ELSE 'table' END AS [type], CAST(SUM(p.rows) AS BIGINT) AS [estimatedRows]
       FROM sys.objects o
       JOIN sys.schemas s ON s.schema_id = o.schema_id
       LEFT JOIN sys.partitions p ON p.object_id = o.object_id AND p.index_id IN (0, 1)
       WHERE o.type IN ${types} AND o.is_ms_shipped = 0
       GROUP BY s.name, o.name, o.type
       ORDER BY s.name, o.name`
    );
    return rows.map((r) => ({ schema: r.schema, name: r.name, type: r.type, estimatedRows: r.estimatedRows === null ? null : Number(r.estimatedRows) }));
  }

  async describeTable(table: string, schema?: string): Promise<ColumnInfo[]> {
    const rows = await this.query<{ name: string; dataType: string; nullable: boolean | number; defaultValue: string | null; isPrimaryKey: number; ordinal: number }>(
      `SELECT c.name AS [name], t.name AS [dataType], c.is_nullable AS [nullable], dc.definition AS [defaultValue],
              CASE WHEN EXISTS (
                SELECT 1 FROM sys.indexes i
                JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
                WHERE i.object_id = c.object_id AND i.is_primary_key = 1 AND ic.column_id = c.column_id
              ) THEN 1 ELSE 0 END AS [isPrimaryKey],
              c.column_id AS [ordinal]
       FROM sys.columns c
       JOIN sys.objects o ON o.object_id = c.object_id
       JOIN sys.schemas s ON s.schema_id = o.schema_id
       JOIN sys.types t ON t.user_type_id = c.user_type_id
       LEFT JOIN sys.default_constraints dc ON dc.object_id = c.default_object_id
       WHERE o.type IN ('U','V') AND o.name = @name AND (@schema IS NULL OR s.name = @schema)
       ORDER BY c.column_id`,
      { name: table, schema: schema ?? null }
    );
    return rows.map((r) => ({ name: r.name, dataType: r.dataType, nullable: !!r.nullable, defaultValue: r.defaultValue ?? null, isPrimaryKey: !!r.isPrimaryKey, ordinal: Number(r.ordinal) }));
  }

  async listIndexes(table?: string): Promise<IndexInfo[]> {
    const rows = await this.query<{ schema: string; table: string; name: string; unique: boolean | number; primary: boolean | number; columns: string }>(
      `SELECT s.name AS [schema], o.name AS [table], i.name AS [name], i.is_unique AS [unique], i.is_primary_key AS [primary],
              STRING_AGG(c.name, ', ') WITHIN GROUP (ORDER BY ic.key_ordinal) AS [columns]
       FROM sys.indexes i
       JOIN sys.objects o ON o.object_id = i.object_id
       JOIN sys.schemas s ON s.schema_id = o.schema_id
       JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 0
       JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
       WHERE i.name IS NOT NULL AND o.is_ms_shipped = 0 AND (@table IS NULL OR o.name = @table)
       GROUP BY s.name, o.name, i.name, i.is_unique, i.is_primary_key
       ORDER BY o.name, i.name`,
      { table: table ?? null }
    );
    return rows.map((r) => ({ schema: r.schema, table: r.table, name: r.name, unique: !!r.unique, primary: !!r.primary, columns: r.columns.split(',').map((c) => c.trim()) }));
  }

  async listRelationships(table?: string): Promise<RelationshipInfo[]> {
    const rows = await this.query<RelationshipInfo>(
      `SELECT fk.name AS [constraint], s.name AS [schema], t.name AS [table], c.name AS [column],
              rs.name AS [referencedSchema], rt.name AS [referencedTable], rc.name AS [referencedColumn]
       FROM sys.foreign_keys fk
       JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
       JOIN sys.tables t ON t.object_id = fkc.parent_object_id
       JOIN sys.schemas s ON s.schema_id = t.schema_id
       JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
       JOIN sys.tables rt ON rt.object_id = fkc.referenced_object_id
       JOIN sys.schemas rs ON rs.schema_id = rt.schema_id
       JOIN sys.columns rc ON rc.object_id = fkc.referenced_object_id AND rc.column_id = fkc.referenced_column_id
       WHERE @table IS NULL OR t.name = @table OR rt.name = @table
       ORDER BY t.name, fk.name, fkc.constraint_column_id`,
      { table: table ?? null }
    );
    return rows.map((r) => ({ ...r }));
  }

  async findColumns(search: string): Promise<ColumnMatch[]> {
    const rows = await this.query<ColumnMatch>(
      `SELECT TOP (200) s.name AS [schema], o.name AS [table], c.name AS [column], t.name AS [dataType]
       FROM sys.columns c
       JOIN sys.objects o ON o.object_id = c.object_id
       JOIN sys.schemas s ON s.schema_id = o.schema_id
       JOIN sys.types t ON t.user_type_id = c.user_type_id
       WHERE o.type IN ('U','V') AND o.is_ms_shipped = 0 AND c.name LIKE @q ESCAPE '\\'
       ORDER BY o.name, c.column_id`,
      { q: '%' + search.replace(/[\\%_[]/g, (m) => '\\' + m) + '%' }
    );
    return rows.map((r) => ({ ...r }));
  }

  async close(): Promise<void> {
    if (this.pool) { await this.pool.close(); this.pool = null; }
  }
}
