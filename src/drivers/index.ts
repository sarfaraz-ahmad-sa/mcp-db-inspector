import type { DatabaseDriver } from '../types.js';
import type { DbConfig } from '../config.js';
import { DemoDriver } from './demo.js';
import { MssqlDriver } from './mssql.js';
import { MysqlDriver } from './mysql.js';
import { PostgresDriver } from './postgres.js';

export function createDriver(cfg: DbConfig): DatabaseDriver {
  switch (cfg.type) {
    case 'demo': return new DemoDriver();
    case 'mssql': return new MssqlDriver(cfg);
    case 'mysql': return new MysqlDriver(cfg);
    case 'postgres': return new PostgresDriver(cfg);
  }
}
