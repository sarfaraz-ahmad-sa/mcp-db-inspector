import { describe, expect, it } from 'vitest';
import { DemoDriver } from '../src/drivers/demo.js';
import { createHandlers } from '../src/tools/handlers.js';

describe('demo driver + handlers', () => {
  const driver = new DemoDriver();
  const h = createHandlers(driver);

  it('reports database info', async () => {
    const info = await h.dbInfo();
    expect(info.database).toBe('demo_shop');
    expect(info.version).toBe('1.0.0');
  });

  it('lists tables and views with row estimates', async () => {
    const all = await h.listTables();
    expect(all.count).toBe(6);
    expect(all.tables.find((t) => t.name === 'orders')).toMatchObject({ type: 'table', estimatedRows: 48210 });
    const tablesOnly = await h.listTables({ includeViews: false });
    expect(tablesOnly.tables.every((t) => t.type === 'table')).toBe(true);
  });

  it('filters list_tables by schema and name substring (case-insensitive)', async () => {
    expect((await h.listTables({ nameContains: 'ORDER' })).tables.map((t) => t.name)).toEqual(['orders', 'order_items', 'vw_customer_orders']);
    expect((await h.listTables({ schema: 'dbo', nameContains: 'invoice' })).count).toBe(1);
    expect((await h.listTables({ schema: 'sales' })).count).toBe(0);
  });

  it('describes a table with primary key metadata', async () => {
    const res = await h.describeTable({ table: 'ORDER_ITEMS' });
    expect(res.found).toBe(true);
    if (res.found) {
      expect(res.primaryKey).toEqual(['id']);
      expect(res.columns.map((c) => c.name)).toContain('unit_price');
      expect(res.columns.find((c) => c.name === 'quantity')).toMatchObject({ defaultValue: '1', nullable: false });
    }
  });

  it('explains when a table does not exist', async () => {
    const res = await h.describeTable({ table: 'missing_table' });
    expect(res.found).toBe(false);
    if (!res.found) expect(res.message).toContain('list_tables');
  });

  it('lists indexes globally and for one table', async () => {
    expect((await h.listIndexes()).count).toBe(10);
    const orders = await h.listIndexes({ table: 'orders' });
    expect(orders.indexes.map((i) => i.name)).toEqual(['PK_orders', 'IX_orders_customer_id', 'IX_orders_status_ordered_at']);
    expect(orders.indexes.find((i) => i.name === 'IX_orders_status_ordered_at')?.columns).toEqual(['status', 'ordered_at']);
  });

  it('lists relationships where a table is the source or the target', async () => {
    expect((await h.listRelationships()).count).toBe(4);
    const customers = await h.listRelationships({ table: 'customers' });
    expect(customers.relationships.map((r) => r.constraint)).toEqual(['FK_orders_customers']);
    const orders = await h.listRelationships({ table: 'orders' });
    expect(orders.relationships.map((r) => r.constraint).sort()).toEqual(['FK_invoices_orders', 'FK_order_items_orders', 'FK_orders_customers']);
  });

  it('finds columns by name and requires at least 2 characters', async () => {
    const email = await h.findColumns({ search: 'EMAIL' });
    expect(email.matches).toEqual([{ schema: 'dbo', table: 'customers', column: 'email', dataType: 'nvarchar(180)' }]);
    const id = await h.findColumns({ search: 'id' });
    expect(id.count).toBeGreaterThan(4);
    const tooShort = await h.findColumns({ search: 'e' });
    expect(tooShort.count).toBe(0);
    expect(tooShort.message).toBeDefined();
  });
});
