import pg from 'pg';
import type { ColumnInfo, ColumnMatch, DatabaseDriver, DriverInfo, IndexInfo, RelationshipInfo, TableInfo } from '../types.js';
import type { DbConfig } from '../config.js';

/** PostgreSQL driver (information_schema + pg_catalog, parameterised, read-only). */
export class PostgresDriver implements DatabaseDriver {
  readonly name = 'postgres';
  private pool: pg.Pool | null = null;
  constructor(private readonly cfg: DbConfig) {}

  private getPool(): pg.Pool {
    if (!this.pool) {
      this.pool = new pg.Pool({
        host: this.cfg.host, port: this.cfg.port, database: this.cfg.database, user: this.cfg.user, password: this.cfg.password,
        max: 2, connectionTimeoutMillis: this.cfg.timeoutMs ?? 15000, query_timeout: this.cfg.timeoutMs ?? 15000,
      });
    }
    return this.pool;
  }

  private async rows<T>(sqlText: string, params: unknown[] = []): Promise<T[]> {
    const res = await this.getPool().query(sqlText, params);
    return res.rows as T[];
  }

  async info(): Promise<DriverInfo> {
    const r = await this.rows<{ version: string; database: string }>('SELECT version() AS version, current_database() AS database');
    return { product: 'PostgreSQL', version: r[0]?.version ?? '', database: r[0]?.database ?? '' };
  }

  async listTables(includeViews: boolean): Promise<TableInfo[]> {
    const types = includeViews ? "('BASE TABLE','VIEW')" : "('BASE TABLE')";
    const r = await this.rows<{ schema: string; name: string; type: string; estimatedRows: number | null }>(
      `SELECT t.table_schema AS schema, t.table_name AS name, t.table_type AS type,
              CASE WHEN t.table_type = 'BASE TABLE' THEN (SELECT c.reltuples::bigint FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = t.table_schema AND c.relname = t.table_name) END AS "estimatedRows"
       FROM information_schema.tables t
       WHERE t.table_schema NOT IN ('pg_catalog','information_schema') AND t.table_type IN ${types}
       ORDER BY t.table_schema, t.table_name`
    );
    return r.map((x) => ({ schema: x.schema, name: x.name, type: x.type === 'VIEW' ? 'view' : 'table', estimatedRows: x.estimatedRows === null ? null : Number(x.estimatedRows) }));
  }

  async describeTable(table: string, schema?: string): Promise<ColumnInfo[]> {
    const r = await this.rows<{ name: string; dataType: string; nullable: string; defaultValue: string | null; isPrimaryKey: boolean; ordinal: number }>(
      `SELECT c.column_name AS name,
              CASE WHEN c.character_maximum_length IS NOT NULL THEN c.data_type || '(' || c.character_maximum_length || ')'
                   WHEN c.numeric_precision IS NOT NULL AND c.data_type = 'numeric' THEN c.data_type || '(' || c.numeric_precision || ',' || COALESCE(c.numeric_scale,0) || ')'
                   ELSE c.data_type END AS "dataType",
              c.is_nullable AS nullable, c.column_default AS "defaultValue",
              EXISTS (
                SELECT 1 FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema AND tc.table_name = kcu.table_name
                WHERE tc.constraint_type = 'PRIMARY KEY' AND kcu.table_schema = c.table_schema AND kcu.table_name = c.table_name AND kcu.column_name = c.column_name
              ) AS "isPrimaryKey",
              c.ordinal_position AS ordinal
       FROM information_schema.columns c
       WHERE c.table_name = $1 AND ($2::text IS NULL OR c.table_schema = $2) AND c.table_schema NOT IN ('pg_catalog','information_schema')
       ORDER BY c.ordinal_position`,
      [table, schema ?? null]
    );
    return r.map((x) => ({ name: x.name, dataType: x.dataType, nullable: x.nullable === 'YES', defaultValue: x.defaultValue ?? null, isPrimaryKey: !!x.isPrimaryKey, ordinal: Number(x.ordinal) }));
  }

  async listIndexes(table?: string): Promise<IndexInfo[]> {
    const r = await this.rows<{ schema: string; table: string; name: string; unique: boolean; primary: boolean; columns: string[] }>(
      `SELECT ns.nspname AS schema, t.relname AS table, i.relname AS name, ix.indisunique AS unique, ix.indisprimary AS primary,
              array_agg(a.attname ORDER BY k.n) AS columns
       FROM pg_index ix
       JOIN pg_class t ON t.oid = ix.indrelid
       JOIN pg_namespace ns ON ns.oid = t.relnamespace
       JOIN pg_class i ON i.oid = ix.indexrelid
       JOIN LATERAL unnest(ix.indkey) WITH ORDINALITY AS k(attnum, n) ON true
       JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
       WHERE ns.nspname NOT IN ('pg_catalog','information_schema') AND ($1::text IS NULL OR t.relname = $1)
       GROUP BY ns.nspname, t.relname, i.relname, ix.indisunique, ix.indisprimary
       ORDER BY t.relname, i.relname`,
      [table ?? null]
    );
    return r.map((x) => ({ schema: x.schema, table: x.table, name: x.name, unique: !!x.unique, primary: !!x.primary, columns: x.columns }));
  }

  async listRelationships(table?: string): Promise<RelationshipInfo[]> {
    const r = await this.rows<RelationshipInfo>(
      `SELECT con.conname AS constraint, nsp.nspname AS schema, rel.relname AS table, att.attname AS "column",
              fnsp.nspname AS "referencedSchema", frel.relname AS "referencedTable", fatt.attname AS "referencedColumn"
       FROM pg_constraint con
       JOIN pg_class rel ON rel.oid = con.conrelid
       JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
       JOIN pg_class frel ON frel.oid = con.confrelid
       JOIN pg_namespace fnsp ON fnsp.oid = frel.relnamespace
       JOIN LATERAL unnest(con.conkey, con.confkey) WITH ORDINALITY AS k(attnum, fattnum, n) ON true
       JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = k.attnum
       JOIN pg_attribute fatt ON fatt.attrelid = frel.oid AND fatt.attnum = k.fattnum
       WHERE con.contype = 'f' AND nsp.nspname NOT IN ('pg_catalog','information_schema') AND ($1::text IS NULL OR rel.relname = $1)
       ORDER BY rel.relname, con.conname, k.n`,
      [table ?? null]
    );
    return r.map((x) => ({ ...x }));
  }

  async findColumns(search: string): Promise<ColumnMatch[]> {
    const q = '%' + search.replace(/[\\%_]/g, (m) => '\\' + m) + '%';
    const r = await this.rows<ColumnMatch>(
      `SELECT table_schema AS schema, table_name AS table, column_name AS column, data_type AS "dataType"
       FROM information_schema.columns
       WHERE table_schema NOT IN ('pg_catalog','information_schema') AND column_name ILIKE $1 ESCAPE '\\'
       ORDER BY table_name, ordinal_position LIMIT 200`,
      [q]
    );
    return r.map((x) => ({ ...x }));
  }

  async close(): Promise<void> {
    if (this.pool) { await this.pool.end(); this.pool = null; }
  }
}
