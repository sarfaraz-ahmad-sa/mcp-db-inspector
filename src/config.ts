export type DbType = 'demo' | 'mssql' | 'mysql' | 'postgres';

export interface DbConfig {
  type: DbType;
  host?: string;
  port?: number;
  database?: string;
  user?: string;
  password?: string;
  /** SQL Server only: encrypt connection (default true). */
  encrypt?: boolean;
  /** SQL Server only: trust self-signed server certificates (default false). */
  trustServerCertificate?: boolean;
  /** Optional query timeout in milliseconds (default 15000). */
  timeoutMs?: number;
}

const TYPES: DbType[] = ['demo', 'mssql', 'mysql', 'postgres'];

function required(env: NodeJS.ProcessEnv, key: string, type: DbType): string {
  const value = env[key]?.trim();
  if (!value) {
    throw new Error(`Missing ${key}. Set it in the MCP server env block for ${type}.`);
  }
  return value;
}

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): DbConfig {
  const rawType = (env.MCP_DB_TYPE ?? 'demo').trim().toLowerCase();
  if (!TYPES.includes(rawType as DbType)) {
    throw new Error(`Unsupported MCP_DB_TYPE "${rawType}". Use one of: ${TYPES.join(', ')}.`);
  }
  const type = rawType as DbType;
  if (type === 'demo') return { type };

  const cfg: DbConfig = {
    type,
    host: required(env, 'MCP_DB_HOST', type),
    database: required(env, 'MCP_DB_DATABASE', type),
    user: required(env, 'MCP_DB_USER', type),
    password: env.MCP_DB_PASSWORD ?? '',
    timeoutMs: Number(env.MCP_DB_TIMEOUT_MS ?? '15000') || 15000,
  };

  if (type === 'mssql') {
    cfg.port = Number(env.MCP_DB_PORT ?? '1433') || 1433;
    cfg.encrypt = bool(env.MCP_DB_ENCRYPT, true);
    cfg.trustServerCertificate = bool(env.MCP_DB_TRUST_CERT, false);
  } else if (type === 'mysql') {
    cfg.port = Number(env.MCP_DB_PORT ?? '3306') || 3306;
  } else {
    cfg.port = Number(env.MCP_DB_PORT ?? '5432') || 5432;
  }
  return cfg;
}
