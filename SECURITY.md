# Security

`mcp-db-inspector` is designed to be safe to run against production databases that an AI assistant should only *see the structure of*.

## Design guarantees

1. **No arbitrary SQL tool.** Tools accept names and filters; every SQL statement is a fixed constant in the driver source and can only be changed by editing the code.
2. **Parameterised queries.** User input is bound as a parameter — never concatenated into SQL. `LIKE` searches escape `%`, `_` and `\` in user input.
3. **Metadata only.** Only catalogue views are queried. There is no code path that selects table rows.
4. **No writes.** No `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `GRANT` or `EXEC` statement exists in any driver.
5. **No credential leakage.** Passwords are read from environment variables, never printed to stdout/stderr, never returned in tool output and never written to logs.
6. **Least privilege friendly.** Works with a read-only metadata user; see README for grant scripts.

## Recommendations

- Use a dedicated database user with metadata/read-only visibility only.
- Keep `MCP_DB_TRUST_CERT=false` in production; prefer encrypted connections.
- Prefer read replicas for very large or busy databases.
- Review each release before upgrading.

## Reporting a vulnerability

Please open a private security advisory on GitHub (Security → Report a vulnerability) or email **sarfaraza19990@gmail.com**. Do not include production credentials in reports. You can expect an acknowledgement within 48 hours.
