import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { DatabaseDriver } from './types.js';
import { createHandlers } from './tools/handlers.js';

export const SERVER_NAME = 'mcp-db-inspector';
export const SERVER_VERSION = '1.0.0';

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

function json(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] };
}

/** Builds the MCP server around a driver. Only read-only inspection tools are registered. */
export function createServer(driver: DatabaseDriver): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  const h = createHandlers(driver);

  server.registerTool(
    'db_info',
    { title: 'Database info', description: 'Return the database product, version and current database name. Read-only.', annotations: READ_ONLY, inputSchema: {} },
    async () => json(await h.dbInfo())
  );

  server.registerTool(
    'list_tables',
    {
      title: 'List tables and views',
      description: 'List tables (and optionally views) with schema, type and estimated row counts. Optionally filter by schema or name substring. Read-only.',
      annotations: READ_ONLY,
      inputSchema: {
        schema: z.string().min(1).optional().describe('Exact schema name, for example dbo or public'),
        includeViews: z.boolean().optional().describe('Include views (default true)'),
        nameContains: z.string().min(1).optional().describe('Only return tables whose name contains this text (case-insensitive)'),
      },
    },
    async (args) => json(await h.listTables(args))
  );

  server.registerTool(
    'describe_table',
    {
      title: 'Describe a table',
      description: 'Return every column of a table or view with data type, nullability, default value, primary-key flag and ordinal position. Read-only.',
      annotations: READ_ONLY,
      inputSchema: {
        table: z.string().min(1).describe('Table or view name, for example orders'),
        schema: z.string().min(1).optional().describe('Exact schema name when the table is not in the default schema'),
      },
    },
    async (args) => json(await h.describeTable(args))
  );

  server.registerTool(
    'list_indexes',
    {
      title: 'List indexes',
      description: 'List indexes with uniqueness, primary-key flag and ordered column list. Optionally filter to one table. Read-only.',
      annotations: READ_ONLY,
      inputSchema: { table: z.string().min(1).optional().describe('Only return indexes for this table') },
    },
    async (args) => json(await h.listIndexes(args))
  );

  server.registerTool(
    'list_relationships',
    {
      title: 'List foreign-key relationships',
      description: 'List foreign keys: constraint name, table, column and referenced table and column. Optionally filter to relationships that touch one table. Read-only.',
      annotations: READ_ONLY,
      inputSchema: { table: z.string().min(1).optional().describe('Only return relationships where this table is the source or target') },
    },
    async (args) => json(await h.listRelationships(args))
  );

  server.registerTool(
    'find_columns',
    {
      title: 'Find columns by name',
      description: 'Search every table and view for columns whose name contains the given text (at least 2 characters). Useful for questions like "where is the email stored?". Read-only.',
      annotations: READ_ONLY,
      inputSchema: { search: z.string().min(1).describe('Part of a column name, for example email or customer_id') },
    },
    async (args) => json(await h.findColumns(args))
  );

  return server;
}
