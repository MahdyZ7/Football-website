---
name: Development PostgreSQL TLS
description: Development database connections from migration scripts
---
Use verified TLS for development database migrations.
**Why:** The development database rejects insecure connections even when the script only enables TLS in production.
**How to apply:** Prefix node-postgres migration commands with PGSSLMODE=verify-full without changing the target environment.
