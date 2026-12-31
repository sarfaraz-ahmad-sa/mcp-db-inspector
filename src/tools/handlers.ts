import type { DatabaseDriver } from '../types.js';

export interface ListTablesInput { schema?: string; includeViews?: boolean; nameContains?: string }
export interface DescribeTableInput { table: string; schema?: string }
export interface TableFilterInput { table?: string }
export interface FindColumnsInput { search: string }

/** Pure read-only handlers shared by the MCP server and the tests. */
export function createHandlers(driver: DatabaseDriver) {
  return {
    async dbInfo() {
      return driver.info();
    },

    async listTables(input: ListTablesInput = {}) {
      const includeViews = input.includeViews ?? true;
      let tables = await driver.listTables(includeViews);
      if (input.schema) {
        const s = input.schema.toLowerCase();
        tables = tables.filter((t) => t.schema.toLowerCase() === s);
      }
      if (input.nameContains) {
        const q = input.nameContains.toLowerCase();
        tables = tables.filter((t) => t.name.toLowerCase().includes(q));
      }
      return { count: tables.length, tables };
    },

    async describeTable(input: DescribeTableInput) {
      const columns = await driver.describeTable(input.table, input.schema);
      if (columns.length === 0) {
        return { found: false as const, table: input.table, message: `No table or view named "${input.table}" was found. Use list_tables to see available names.` };
      }
      const primaryKey = columns.filter((c) => c.isPrimaryKey).sort((a, b) => a.ordinal - b.ordinal).map((c) => c.name);
      return { found: true as const, table: input.table, columnCount: columns.length, primaryKey, columns };
    },

    async listIndexes(input: TableFilterInput = {}) {
      const indexes = await driver.listIndexes(input.table);
      return { count: indexes.length, indexes };
    },

    async listRelationships(input: TableFilterInput = {}) {
      const relationships = await driver.listRelationships(input.table);
      return { count: relationships.length, relationships };
    },

    async findColumns(input: FindColumnsInput) {
      const search = (input.search ?? '').trim();
      if (search.length < 2) {
        return { count: 0, matches: [], message: 'Provide at least 2 characters to search for.' };
      }
      const matches = await driver.findColumns(search);
      return { count: matches.length, search, matches };
    },
  };
}
