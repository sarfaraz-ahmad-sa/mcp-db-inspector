import mysql from 'mysql2/promise';
import type { ColumnInfo, ColumnMatch, DatabaseDriver, DriverInfo, IndexInfo, RelationshipInfo, TableInfo } from '../types.js';
import type { DbConfig } from '../config.js';

/** MySQL / MariaDB driver (information_schema only, parameterised, read-only). */
export class MysqlDriver implements DatabaseDriver {
  readonly name = 'mysql';
  private pool: mysql.Pool | null = null;
  constructor(private readonly cfg: DbConfig) {}

  private getPool(): mysql.Pool {
    if (!this.pool) {
      this.pool = mysql.createPool({
        host: this.cfg.host, port: this.cfg.port, database: this.cfg.database, user: this.cfg.user, password: this.cfg.password,
        connectionLimit: 2, waitForConnections: true, connectTimeout: this.cfg.timeoutMs ?? 15000,
      });
    }
    return this.pool;
  }

  private async rows<T>(sqlText: string, params: unknown[] = []): Promise<T[]> {
    const [result] = await this.getPool().query(sqlText, params);
    return result as T[];
  }

  async info(): Promise<DriverInfo> {
    const r = await this.rows<{ version: string; database: string | null }>('SELECT VERSION() AS version, DATABASE() AS `database`');
    return { product: `MySQL/MariaDB ${r[0]?.version ?? ''}`.trim(), version: r[0]?.version ?? '', database: r[0]?.database ?? this.cfg.database ?? '' };
  }

  async listTables(includeViews: boolean): Promise<TableInfo[]> {
    const types = includeViews ? "('BASE TABLE','VIEW')" : "('BASE TABLE')";
    const r = await this.rows<{ schema: string; name: string; type: string; estimatedRows: number | null }>(
      `SELECT TABLE_SCHEMA AS \`schema\`, TABLE_NAME AS \`name\`, TABLE_TYPE AS \`type\`, TABLE_ROWS AS \`estimatedRows\`
       FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE IN ${types} ORDER BY TABLE_NAME`
    );
    return r.map((x) => ({ schema: x.schema, name: x.name, type: x.type === 'VIEW' ? 'view' : 'table', estimatedRows: x.estimatedRows === null ? null : Number(x.estimatedRows) }));
  }

  async describeTable(table: string, schema?: string): Promise<ColumnInfo[]> {
    const r = await this.rows<{ name: string; dataType: string; nullable: string; defaultValue: string | null; columnKey: string; ordinal: number }>(
      `SELECT COLUMN_NAME AS \`name\`, COLUMN_TYPE AS \`dataType\`, IS_NULLABLE AS \`nullable\`, COLUMN_DEFAULT AS \`defaultValue\`, COLUMN_KEY AS \`columnKey\`, ORDINAL_POSITION AS \`ordinal\`
       FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = COALESCE(?, DATABASE()) AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION`,
      [schema ?? null, table]
    );
    return r.map((x) => ({ name: x.name, dataType: x.dataType, nullable: x.nullable === 'YES', defaultValue: x.defaultValue ?? null, isPrimaryKey: x.columnKey === 'PRI', ordinal: Number(x.ordinal) }));
  }

  async listIndexes(table?: string): Promise<IndexInfo[]> {
    const r = await this.rows<{ schema: string; table: string; name: string; nonUnique: number; columnName: string; seq: number }>(
      `SELECT TABLE_SCHEMA AS \`schema\`, TABLE_NAME AS \`table\`, INDEX_NAME AS \`name\`, NON_UNIQUE AS \`nonUnique\`, COLUMN_NAME AS \`columnName\`, SEQ_IN_INDEX AS \`seq\`
       FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND (? IS NULL OR TABLE_NAME = ?) ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`,
      [table ?? null, table ?? null]
    );
    const map = new Map<string, IndexInfo>();
    for (const x of r) {
      const key = x.table + '.' + x.name;
      let idx = map.get(key);
      if (!idx) { idx = { schema: x.schema, table: x.table, name: x.name, unique: Number(x.nonUnique) === 0, primary: x.name === 'PRIMARY', columns: [] }; map.set(key, idx); }
      idx.columns.push(x.columnName);
    }
    return [...map.values()];
  }

  async listRelationships(table?: string): Promise<RelationshipInfo[]> {
    const r = await this.rows<{ constraint: string; schema: string; table: string; column: string; referencedSchema: string; referencedTable: string; referencedColumn: string }>(
      `SELECT CONSTRAINT_NAME AS \`constraint\`, TABLE_SCHEMA AS \`schema\`, TABLE_NAME AS \`table\`, COLUMN_NAME AS \`column\`, REFERENCED_TABLE_SCHEMA AS \`referencedSchema\`, REFERENCED_TABLE_NAME AS \`referencedTable\`, REFERENCED_COLUMN_NAME AS \`referencedColumn\`
       FROM information_schema.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL AND (? IS NULL OR TABLE_NAME = ? OR REFERENCED_TABLE_NAME = ?)
       ORDER BY TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION`,
      [table ?? null, table ?? null, table ?? null]
    );
    return r.map((x) => ({ ...x }));
  }

  async findColumns(search: string): Promise<ColumnMatch[]> {
    const q = '%' + search.replace(/[\\%_]/g, (m) => '\\' + m) + '%';
    const r = await this.rows<ColumnMatch>(
      `SELECT TABLE_SCHEMA AS \`schema\`, TABLE_NAME AS \`table\`, COLUMN_NAME AS \`column\`, COLUMN_TYPE AS \`dataType\`
       FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME LIKE ? ORDER BY TABLE_NAME, ORDINAL_POSITION LIMIT 200`,
      [q]
    );
    return r.map((x) => ({ ...x }));
  }

  async close(): Promise<void> {
    if (this.pool) { await this.pool.end(); this.pool = null; }
  }
}
