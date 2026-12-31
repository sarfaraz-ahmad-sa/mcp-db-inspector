import type { ColumnInfo, ColumnMatch, DatabaseDriver, DriverInfo, IndexInfo, RelationshipInfo, TableInfo } from '../types.js';

const TABLES: TableInfo[] = [
  { schema: 'dbo', name: 'customers', type: 'table', estimatedRows: 1240 },
  { schema: 'dbo', name: 'orders', type: 'table', estimatedRows: 48210 },
  { schema: 'dbo', name: 'order_items', type: 'table', estimatedRows: 191344 },
  { schema: 'dbo', name: 'products', type: 'table', estimatedRows: 860 },
  { schema: 'dbo', name: 'invoices', type: 'table', estimatedRows: 47980 },
  { schema: 'dbo', name: 'vw_customer_orders', type: 'view', estimatedRows: null },
];

const COLUMNS: Record<string, Omit<ColumnInfo, 'ordinal'>[]> = {
  customers: [
    { name: 'id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: true },
    { name: 'full_name', dataType: 'nvarchar(120)', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'email', dataType: 'nvarchar(180)', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'phone', dataType: 'varchar(20)', nullable: true, defaultValue: null, isPrimaryKey: false },
    { name: 'city', dataType: 'nvarchar(80)', nullable: true, defaultValue: null, isPrimaryKey: false },
    { name: 'created_at', dataType: 'datetime2', nullable: false, defaultValue: 'getutcdate()', isPrimaryKey: false },
  ],
  orders: [
    { name: 'id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: true },
    { name: 'customer_id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'status', dataType: 'varchar(20)', nullable: false, defaultValue: "'pending'", isPrimaryKey: false },
    { name: 'total_amount', dataType: 'decimal(12,2)', nullable: false, defaultValue: '0', isPrimaryKey: false },
    { name: 'ordered_at', dataType: 'datetime2', nullable: false, defaultValue: 'getutcdate()', isPrimaryKey: false },
  ],
  order_items: [
    { name: 'id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: true },
    { name: 'order_id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'product_id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'quantity', dataType: 'int', nullable: false, defaultValue: '1', isPrimaryKey: false },
    { name: 'unit_price', dataType: 'decimal(12,2)', nullable: false, defaultValue: null, isPrimaryKey: false },
  ],
  products: [
    { name: 'id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: true },
    { name: 'sku', dataType: 'varchar(40)', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'name', dataType: 'nvarchar(160)', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'price', dataType: 'decimal(12,2)', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'stock_qty', dataType: 'int', nullable: false, defaultValue: '0', isPrimaryKey: false },
  ],
  invoices: [
    { name: 'id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: true },
    { name: 'order_id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'invoice_number', dataType: 'varchar(30)', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'issued_at', dataType: 'datetime2', nullable: false, defaultValue: 'getutcdate()', isPrimaryKey: false },
    { name: 'paid_amount', dataType: 'decimal(12,2)', nullable: false, defaultValue: '0', isPrimaryKey: false },
  ],
  vw_customer_orders: [
    { name: 'customer_id', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'full_name', dataType: 'nvarchar(120)', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'order_count', dataType: 'int', nullable: false, defaultValue: null, isPrimaryKey: false },
    { name: 'lifetime_value', dataType: 'decimal(18,2)', nullable: false, defaultValue: null, isPrimaryKey: false },
  ],
};

const INDEXES: IndexInfo[] = [
  { schema: 'dbo', table: 'customers', name: 'PK_customers', unique: true, primary: true, columns: ['id'] },
  { schema: 'dbo', table: 'customers', name: 'UQ_customers_email', unique: true, primary: false, columns: ['email'] },
  { schema: 'dbo', table: 'orders', name: 'PK_orders', unique: true, primary: true, columns: ['id'] },
  { schema: 'dbo', table: 'orders', name: 'IX_orders_customer_id', unique: false, primary: false, columns: ['customer_id'] },
  { schema: 'dbo', table: 'orders', name: 'IX_orders_status_ordered_at', unique: false, primary: false, columns: ['status', 'ordered_at'] },
  { schema: 'dbo', table: 'order_items', name: 'PK_order_items', unique: true, primary: true, columns: ['id'] },
  { schema: 'dbo', table: 'order_items', name: 'IX_order_items_order_id', unique: false, primary: false, columns: ['order_id'] },
  { schema: 'dbo', table: 'products', name: 'PK_products', unique: true, primary: true, columns: ['id'] },
  { schema: 'dbo', table: 'products', name: 'UQ_products_sku', unique: true, primary: false, columns: ['sku'] },
  { schema: 'dbo', table: 'invoices', name: 'PK_invoices', unique: true, primary: true, columns: ['id'] },
];

const RELATIONSHIPS: RelationshipInfo[] = [
  { constraint: 'FK_orders_customers', schema: 'dbo', table: 'orders', column: 'customer_id', referencedSchema: 'dbo', referencedTable: 'customers', referencedColumn: 'id' },
  { constraint: 'FK_order_items_orders', schema: 'dbo', table: 'order_items', column: 'order_id', referencedSchema: 'dbo', referencedTable: 'orders', referencedColumn: 'id' },
  { constraint: 'FK_order_items_products', schema: 'dbo', table: 'order_items', column: 'product_id', referencedSchema: 'dbo', referencedTable: 'products', referencedColumn: 'id' },
  { constraint: 'FK_invoices_orders', schema: 'dbo', table: 'invoices', column: 'order_id', referencedSchema: 'dbo', referencedTable: 'orders', referencedColumn: 'id' },
];

/** Built-in sample schema so the server can be tried without a real database. */
export class DemoDriver implements DatabaseDriver {
  readonly name = 'demo';

  async info(): Promise<DriverInfo> {
    return { product: 'mcp-db-inspector demo schema', version: '1.0.0', database: 'demo_shop' };
  }

  async listTables(includeViews: boolean): Promise<TableInfo[]> {
    return TABLES.filter((t) => includeViews || t.type === 'table').map((t) => ({ ...t }));
  }

  private findTable(table: string, schema?: string): TableInfo | undefined {
    const lower = table.toLowerCase();
    return TABLES.find((t) => t.name.toLowerCase() === lower && (!schema || t.schema.toLowerCase() === schema.toLowerCase()));
  }

  async describeTable(table: string, schema?: string): Promise<ColumnInfo[]> {
    const found = this.findTable(table, schema);
    if (!found) return [];
    const cols = COLUMNS[found.name] ?? [];
    return cols.map((c, i) => ({ ...c, ordinal: i + 1 }));
  }

  async listIndexes(table?: string): Promise<IndexInfo[]> {
    if (!table) return INDEXES.map((i) => ({ ...i, columns: [...i.columns] }));
    const lower = table.toLowerCase();
    return INDEXES.filter((i) => i.table.toLowerCase() === lower).map((i) => ({ ...i, columns: [...i.columns] }));
  }

  async listRelationships(table?: string): Promise<RelationshipInfo[]> {
    if (!table) return RELATIONSHIPS.map((r) => ({ ...r }));
    const lower = table.toLowerCase();
    return RELATIONSHIPS.filter((r) => r.table.toLowerCase() === lower || r.referencedTable.toLowerCase() === lower).map((r) => ({ ...r }));
  }

  async findColumns(search: string): Promise<ColumnMatch[]> {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const out: ColumnMatch[] = [];
    for (const t of TABLES) {
      for (const c of COLUMNS[t.name] ?? []) {
        if (c.name.toLowerCase().includes(q)) out.push({ schema: t.schema, table: t.name, column: c.name, dataType: c.dataType });
      }
    }
    return out;
  }

  async close(): Promise<void> {
    // nothing to close
  }
}
