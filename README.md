# mcp-db-inspector

**Give your AI assistant eyes on your database schema — read-only, safe and local.**

`mcp-db-inspector` is a **Model Context Protocol (MCP) server** that lets Claude, Cursor, VS Code Copilot, Windsurf and any MCP-compatible AI client inspect the schema of **Microsoft SQL Server**, **MySQL / MariaDB** and **PostgreSQL** databases — without ever running a write statement or reading your row data.

[![MCP](https://img.shields.io/badge/MCP-server-6D28D9?style=for-the-badge&logo=modelcontextprotocol&logoColor=white)](https://modelcontextprotocol.io)
[![Node](https://img.shields.io/badge/Node.js-20%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](#)
[![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

Built by [Sarfaraz Ahmad](https://github.com/sarfaraz-ahmad-sa) — Team Lead & Full-Stack Developer (PHP · Laravel · SQL Server · MySQL · TypeScript · MCP).

---

## Why this exists

AI coding assistants are great at writing queries — until they guess your column names. Pasting your whole schema into every chat is slow and leaks data. Giving an agent raw database access is dangerous.

`mcp-db-inspector` sits in the middle:

- **Schema-aware AI** — the assistant can ask *“what columns does `orders` have?”*, *“which tables reference `customers`?”*, *“where is `email` stored?”* and get exact answers from your live database.
- **Read-only by design** — only six fixed catalogue queries exist. There is **no tool that accepts SQL**. The model cannot run `SELECT *`, cannot update a row and cannot read your data.
- **Metadata only** — answers come from `sys.*`, `information_schema.*` and `pg_catalog.*`: table names, columns, types, indexes and foreign keys. No table rows are ever returned.
- **Runs locally** — a single Node process speaking MCP over stdio. No cloud service, no telemetry, credentials stay in your client's env config.

## Tools

| Tool | What it answers | Example prompt |
| :-- | :-- | :-- |
| `db_info` | Which database product, version and database am I connected to? | “What database am I connected to?” |
| `list_tables` | Which tables and views exist (with estimated rows)? | “List all tables with `order` in the name.” |
| `describe_table` | Columns, data types, nullability, defaults and primary key | “Describe the `invoices` table.” |
| `list_indexes` | Indexes, uniqueness, primary-key flag and column order | “What indexes exist on `orders`?” |
| `list_relationships` | Foreign keys: table → referenced table and columns | “How is `order_items` related to `orders`?” |
| `find_columns` | Which tables contain a column matching a name? | “Where is the customer email stored?” |

Every tool is annotated `readOnlyHint: true`, `destructiveHint: false` in the MCP protocol.

## Quick start

**Requires Node.js 20 or newer.** The server is not yet on npm — run it from a local clone:

```bash
git clone https://github.com/sarfaraz-ahmad-sa/mcp-db-inspector.git
cd mcp-db-inspector
npm ci
npm run build
```

Then point your MCP client at `node /absolute/path/to/mcp-db-inspector/dist/index.js`.

### 1. Try the built-in demo (no database needed)

```jsonc
// Claude Desktop → claude_desktop_config.json
{
  "mcpServers": {
    "db-inspector": {
      "command": "node",
      "args": ["/absolute/path/to/mcp-db-inspector/dist/index.js"],
      "env": { "MCP_DB_TYPE": "demo" }
    }
  }
}
```

The demo driver ships a small sample shop schema (`customers`, `orders`, `order_items`, `products`, `invoices`, `vw_customer_orders`) so you can test every tool immediately.

### 2. Connect a real database

### SQL Server

```jsonc
{
  "mcpServers": {
    "db-inspector": {
      "command": "node",
      "args": ["/absolute/path/to/mcp-db-inspector/dist/index.js"],
      "env": {
        "MCP_DB_TYPE": "mssql",
        "MCP_DB_HOST": "localhost",
        "MCP_DB_PORT": "1433",
        "MCP_DB_DATABASE": "ShopDb",
        "MCP_DB_USER": "mcp_reader",
        "MCP_DB_PASSWORD": "your-strong-password",
        "MCP_DB_TRUST_CERT": "true"
      }
    }
  }
}
```

> `MCP_DB_TRUST_CERT=true` is only for local/self-signed servers. Keep it `false` in production.

### MySQL / MariaDB

```jsonc
{ "MCP_DB_TYPE": "mysql", "MCP_DB_HOST": "localhost", "MCP_DB_PORT": "3306", "MCP_DB_DATABASE": "shop", "MCP_DB_USER": "mcp_reader", "MCP_DB_PASSWORD": "..." }
```

### PostgreSQL

```jsonc
{ "MCP_DB_TYPE": "postgres", "MCP_DB_HOST": "localhost", "MCP_DB_PORT": "5432", "MCP_DB_DATABASE": "shop", "MCP_DB_USER": "mcp_reader", "MCP_DB_PASSWORD": "..." }
```

### VS Code / Cursor / Windsurf (`.vscode/mcp.json` or `mcp.json`)

```jsonc
{
  "servers": {
    "db-inspector": {
      "command": "node",
      "args": ["/absolute/path/to/mcp-db-inspector/dist/index.js"],
      "env": { "MCP_DB_TYPE": "mssql", "MCP_DB_HOST": "localhost", "MCP_DB_DATABASE": "ShopDb", "MCP_DB_USER": "mcp_reader", "MCP_DB_PASSWORD": "..." }
    }
  }
}
```

## Configuration

| Variable | Required | Default | Description |
| :-- | :-- | :-- | :-- |
| `MCP_DB_TYPE` | no | `demo` | `demo`, `mssql`, `mysql` or `postgres` |
| `MCP_DB_HOST` | real DBs | — | Database host name or IP |
| `MCP_DB_PORT` | no | 1433 / 3306 / 5432 | Database port |
| `MCP_DB_DATABASE` | real DBs | — | Database name |
| `MCP_DB_USER` | real DBs | — | Database user |
| `MCP_DB_PASSWORD` | real DBs | empty | Database password |
| `MCP_DB_ENCRYPT` | no | `true` | SQL Server: encrypt connection |
| `MCP_DB_TRUST_CERT` | no | `false` | SQL Server: trust self-signed certificate |
| `MCP_DB_TIMEOUT_MS` | no | `15000` | Connection and query timeout |

## Create a read-only database user (recommended)

The server only runs read-only metadata queries, but defence in depth matters — give it a user that could not write even if it tried.

**SQL Server**

```sql
CREATE LOGIN mcp_reader WITH PASSWORD = 'use-a-strong-password';
CREATE USER mcp_reader FOR LOGIN mcp_reader;
GRANT VIEW DEFINITION TO mcp_reader;
GRANT VIEW ANY DEFINITION TO mcp_reader;  -- lets metadata queries see all schemas
```

**MySQL / MariaDB**

```sql
CREATE USER 'mcp_reader'@'%' IDENTIFIED BY 'use-a-strong-password';
GRANT SELECT ON information_schema.* TO 'mcp_reader'@'%';
-- information_schema visibility is limited to objects the user has some privilege on:
GRANT SELECT ON shop.* TO 'mcp_reader'@'%';
```

**PostgreSQL**

```sql
CREATE ROLE mcp_reader LOGIN PASSWORD 'use-a-strong-password';
GRANT CONNECT ON DATABASE shop TO mcp_reader;
GRANT USAGE ON SCHEMA public TO mcp_reader;
-- pg_catalog is readable by every role; information_schema shows only objects the role can access
```

## Example prompts

- “List all tables in this database and describe the `orders` table.”
- “What indexes exist on `order_items`? Suggest a missing index for joining it to `products`.”
- “Which foreign keys point to `customers`?”
- “Find every column whose name contains `amount` and its data type.”
- “Write an `ORDER BY` for the `orders` table using only columns that actually exist.”

## Safety model

| Guarantee | How it is enforced |
| :-- | :-- |
| No arbitrary SQL | Tools accept only names/filters as typed arguments. Every SQL statement is a fixed string in the driver source. |
| No injection | All user input is bound as a parameter (`@name`, `?`, `$1`). `LIKE` wildcards in user input are escaped. |
| No row data | Queries read only catalogue/metadata views (`sys.*`, `information_schema.*`, `pg_catalog.*`). There is no `SELECT * FROM <table>` code path. |
| Metadata only, no DDL | No tool can create, alter, drop or modify anything. |
| Secrets never logged | Passwords come from environment variables, are never printed and are never included in tool output. |
| Bounded output | `find_columns` is capped at 200 rows; identifiers are validated by Zod. |
| Tested | 16 automated tests cover handlers, config and the MCP protocol over an in-memory transport. |

See [SECURITY.md](SECURITY.md) for how to report a vulnerability.

## Architecture

```text
src/
├── index.ts              # CLI entry: stdio transport + config
├── config.ts             # env parsing and validation
├── server.ts             # McpServer: 6 tools, zod schemas, read-only annotations
├── types.ts              # DatabaseDriver contract (read-only)
├── tools/handlers.ts     # pure handler logic (testable without MCP)
└── drivers/
    ├── index.ts          # driver factory
    ├── demo.ts           # built-in sample shop schema
    ├── mssql.ts          # SQL Server (mssql / tedious)
    ├── mysql.ts          # MySQL / MariaDB (mysql2)
    └── postgres.ts       # PostgreSQL (pg)
```

Adding a database is implementing one interface (`DatabaseDriver`) with six read-only methods.

## Development

```bash
npm install
npm run typecheck
npm test          # 16 tests
npm run build
MCP_DB_TYPE=demo node dist/index.js --help
```

A GitHub Actions workflow (Node 20 & 22: `npm ci`, typecheck, build, test) is included at [`ci/github-actions-ci.yml`](ci/github-actions-ci.yml). Copy it to `.github/workflows/ci.yml` to enable CI.

## Roadmap

- [ ] Optional `explain_query` (server-side estimate only) behind an explicit flag
- [ ] `list_routines` for stored procedures and functions
- [ ] Redis / SQLite drivers
- [ ] Published on npm for one-line `npx` use

## More from Sarfaraz

- [OpenReportOps](https://github.com/sarfaraz-ahmad-sa/OpenReportOps) — reporting analysis toolkit with its own MCP server
- [sql-server-health-kit](https://github.com/sarfaraz-ahmad-sa/sql-server-health-kit) · [mysql-health-kit](https://github.com/sarfaraz-ahmad-sa/mysql-health-kit)
- [env-doctor](https://github.com/sarfaraz-ahmad-sa/env-doctor) · [laravel-production-checklist](https://github.com/sarfaraz-ahmad-sa/laravel-production-checklist)
- [Portfolio](https://sarfaraz-ahmad-sa.github.io/SarfarazAhmad/)

## License

[MIT](LICENSE) © Sarfaraz Ahmad
