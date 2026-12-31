export interface DriverInfo {
  product: string;
  version: string;
  database: string;
}

export interface TableInfo {
  schema: string;
  name: string;
  type: 'table' | 'view';
  estimatedRows?: number | null;
}

export interface ColumnInfo {
  name: string;
  dataType: string;
  nullable: boolean;
  defaultValue: string | null;
  isPrimaryKey: boolean;
  ordinal: number;
}

export interface IndexInfo {
  schema: string;
  table: string;
  name: string;
  unique: boolean;
  primary: boolean;
  columns: string[];
}

export interface RelationshipInfo {
  constraint: string;
  schema: string;
  table: string;
  column: string;
  referencedSchema: string;
  referencedTable: string;
  referencedColumn: string;
}

export interface ColumnMatch {
  schema: string;
  table: string;
  column: string;
  dataType: string;
}

/** Read-only contract every database driver implements. No method may modify data. */
export interface DatabaseDriver {
  readonly name: string;
  info(): Promise<DriverInfo>;
  listTables(includeViews: boolean): Promise<TableInfo[]>;
  describeTable(table: string, schema?: string): Promise<ColumnInfo[]>;
  listIndexes(table?: string): Promise<IndexInfo[]>;
  listRelationships(table?: string): Promise<RelationshipInfo[]>;
  findColumns(search: string): Promise<ColumnMatch[]>;
  close(): Promise<void>;
}
