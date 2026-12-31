#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfig } from './config.js';
import { createDriver } from './drivers/index.js';
import { createServer, SERVER_NAME, SERVER_VERSION } from './server.js';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write(
      `${SERVER_NAME} ${SERVER_VERSION}\n\n` +
      'Read-only MCP server that lets AI assistants inspect SQL Server, MySQL/MariaDB and PostgreSQL schemas.\n\n' +
      'Environment:\n' +
      '  MCP_DB_TYPE=demo|mssql|mysql|postgres   Driver to use (default demo)\n' +
      '  MCP_DB_HOST, MCP_DB_PORT, MCP_DB_DATABASE, MCP_DB_USER, MCP_DB_PASSWORD\n' +
      '  MCP_DB_ENCRYPT=true|false               SQL Server: encrypt connection (default true)\n' +
      '  MCP_DB_TRUST_CERT=true|false            SQL Server: trust self-signed certificate (default false)\n' +
      '  MCP_DB_TIMEOUT_MS=15000                 Connection/query timeout\n\n' +
      'Tools: db_info, list_tables, describe_table, list_indexes, list_relationships, find_columns\n'
    );
    return;
  }
  const config = loadConfig(process.env);
  const driver = createDriver(config);
  const server = createServer(driver);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write(`${SERVER_NAME} ${SERVER_VERSION} ready — driver=${driver.name}, read-only tools only\n`);
  const shutdown = async () => { try { await driver.close(); } catch { /* ignore */ } process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  process.stderr.write(`${SERVER_NAME} failed to start: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
