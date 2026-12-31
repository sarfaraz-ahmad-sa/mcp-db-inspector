import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('defaults to the demo driver', () => {
    expect(loadConfig({})).toEqual({ type: 'demo' });
  });

  it('rejects unsupported driver types', () => {
    expect(() => loadConfig({ MCP_DB_TYPE: 'oracle' })).toThrow(/Unsupported MCP_DB_TYPE/);
  });

  it('requires connection variables for real databases', () => {
    expect(() => loadConfig({ MCP_DB_TYPE: 'postgres' })).toThrow(/Missing MCP_DB_HOST/);
  });

  it('applies driver defaults and boolean flags', () => {
    const base = { MCP_DB_HOST: 'db.local', MCP_DB_DATABASE: 'shop', MCP_DB_USER: 'ro', MCP_DB_PASSWORD: 'secret' };
    expect(loadConfig({ ...base, MCP_DB_TYPE: 'mssql' })).toMatchObject({ type: 'mssql', port: 1433, encrypt: true, trustServerCertificate: false, timeoutMs: 15000 });
    expect(loadConfig({ ...base, MCP_DB_TYPE: 'mssql', MCP_DB_TRUST_CERT: 'true', MCP_DB_PORT: '1434' })).toMatchObject({ port: 1434, trustServerCertificate: true });
    expect(loadConfig({ ...base, MCP_DB_TYPE: 'mysql' })).toMatchObject({ port: 3306 });
    expect(loadConfig({ ...base, MCP_DB_TYPE: 'postgres' })).toMatchObject({ port: 5432 });
  });
});
