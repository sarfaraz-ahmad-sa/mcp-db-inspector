import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { createServer } from '../src/server.js';
import { DemoDriver } from '../src/drivers/demo.js';

describe('MCP server over in-memory transport', () => {
  let client: Client;
  beforeAll(async () => {
    const server = createServer(new DemoDriver());
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    client = new Client({ name: 'test-client', version: '1.0.0' });
    await client.connect(clientTransport);
  });
  afterAll(async () => { await client.close(); });

  it('exposes exactly the six read-only inspection tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['db_info', 'describe_table', 'find_columns', 'list_indexes', 'list_relationships', 'list_tables']);
    for (const t of tools) {
      expect(t.annotations?.readOnlyHint).toBe(true);
      expect(t.annotations?.destructiveHint).toBe(false);
      expect(t.description?.length).toBeGreaterThan(20);
    }
  });

  it('calls describe_table and returns structured JSON text', async () => {
    const res = await client.callTool({ name: 'describe_table', arguments: { table: 'customers' } });
    const text = (res.content as { type: string; text: string }[])[0]!.text;
    const data = JSON.parse(text);
    expect(data.found).toBe(true);
    expect(data.primaryKey).toEqual(['id']);
    expect(data.columns.map((c: { name: string }) => c.name)).toContain('email');
  });

  it('calls list_tables with filters and find_columns', async () => {
    const tables = JSON.parse(((await client.callTool({ name: 'list_tables', arguments: { nameContains: 'invoice' } })).content as { text: string }[])[0]!.text);
    expect(tables.count).toBe(1);
    const cols = JSON.parse(((await client.callTool({ name: 'find_columns', arguments: { search: 'order' } })).content as { text: string }[])[0]!.text);
    expect(cols.count).toBeGreaterThan(0);
  });

  it('rejects invalid input through zod validation', async () => {
    const res = await client.callTool({ name: 'describe_table', arguments: {} as Record<string, unknown> });
    expect(res.isError).toBe(true);
  });
});
