# Changelog

All notable changes to mcp-db-inspector are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.0.0] - 2026-12-31

### Added

- Read-only MCP server (stdio) with six tools: `db_info`, `list_tables`, `describe_table`, `list_indexes`, `list_relationships`, `find_columns`.
- Drivers for Microsoft SQL Server (`mssql`), MySQL/MariaDB (`mysql2`) and PostgreSQL (`pg`), plus a built-in `demo` driver with a sample shop schema.
- Zod-validated inputs, read-only MCP annotations and bounded output.
- Environment-based configuration with driver defaults and SQL Server TLS flags.
- 16 automated tests: handler logic, configuration and the MCP protocol over the official in-memory transport.
- Documentation: README, SECURITY, least-privilege grant scripts, CI workflow.
