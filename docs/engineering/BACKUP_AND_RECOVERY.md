# Backup and Recovery

This procedure describes the current single-host SQLite source configuration. It is not evidence that production backups exist or that production recovery targets are met. Agree backup retention, encryption, access roles, data region, recovery-point objective and recovery-time objective before production use.

## Database and files

The gateway opens `<DATA_DIR>/studio.sqlite` and enables SQLite WAL mode. `DATA_DIR` defaults to `invoice-studio/data`; deployments should set it to a private persistent directory outside the static web root. The database contains account/session data and, when intake is enabled, enquiry, prospect, project, quote, audit and outbox records. Treat backups as sensitive personal and business data.

Do not copy only `studio.sqlite` while the gateway is running. WAL transactions may still be in the adjacent `studio.sqlite-wal` file. Prefer SQLite's online backup API; otherwise stop every writer before taking a consistent volume-level copy that includes the database and its WAL/SHM sidecars.

## Create and verify a backup

From a trusted host with the SQLite CLI installed, adapt these paths to the configured private directories. Keep the backup destination outside `DATA_DIR` and outside the public site tree.

```sh
sqlite3 "$DATA_DIR/studio.sqlite" ".backup '/private-backups/titanbyte-YYYY-MM-DD.sqlite'"
sqlite3 /private-backups/titanbyte-YYYY-MM-DD.sqlite "PRAGMA integrity_check; PRAGMA foreign_key_check;"
```

The repository also provides a Node.js online-backup command. Set `DATA_DIR` to the intended database location and provide a private destination directory explicitly:

```sh
DATA_DIR=/data npm --prefix invoice-studio run backup:db -- /private-backups/titanbyte
```

It refuses a symlinked or multiply-linked source database and destinations inside `DATA_DIR` or the application's public web roots, including when an existing parent directory resolves through a symlink. It requires owner-only POSIX directory permissions, creates a uniquely named snapshot, sets the temporary file to mode `0600` before validation, checks integrity and foreign keys, then rechecks the destination before publishing without overwriting an existing filename. The command does not encrypt or upload backups, apply a retention policy, or replace the recovery test. On Windows, restrict the destination with filesystem ACLs.

From the repository root in Windows PowerShell, use Windows paths and set `DATA_DIR` for the current shell:

```powershell
$env:DATA_DIR = 'C:\TitanByte\data'
npm --prefix invoice-studio run backup:db -- 'D:\Private Backups\TitanByte'
```

The destination must be an existing private directory or a new path that the command can create. Review its inherited Windows ACLs before storing database backups there.

Require `integrity_check` to return `ok` and `foreign_key_check` to return no rows. Encrypt the backup before it leaves its protected host, restrict access to named operators, record its source revision and creation time in a separate protected inventory, and verify that the backup can be read after transfer. Do not put backup credentials or customer information in shell history or logs.

Backups need their own expiry and deletion policy. The application's hourly retention purge does not delete records from older backups. Do not retain backups indefinitely or claim a privacy deletion is complete while recoverable copies remain outside the approved retention process.

## Restore

1. Schedule a maintenance window and stop the gateway, scheduler and every other writer.
2. Preserve an access-restricted incident copy of the current data directory before replacing anything.
3. Restore the selected backup into a new or empty private `DATA_DIR`; do not overlay it onto older WAL/SHM sidecars. The repository command accepts a backup file and target directory explicitly:

   ```sh
   npm --prefix invoice-studio run restore:db -- /private-backups/titanbyte-2026-12-03.sqlite /private/recovery-data
   ```

   It refuses a non-empty destination or a destination under either public web root, validates SQLite integrity, foreign keys, a contiguous prefix of known TitanByte migrations, and the table, column, index and trigger structure expected from that prefix before and after the online backup, then publishes `studio.sqlite` atomically. It creates new POSIX directories with owner-only access and sets the database to `0600`; on Windows, inspect and restrict inherited ACLs. The command does not overwrite data, repair a corrupt backup, reverse migrations, or select a source version for you.
4. Confirm the expected migration records and match the application source version to the backup's schema level; migrations are forward-only.
5. Start the matching source version in an isolated recovery environment first. Check `/healthz`, account sign-in, role enforcement, and representative records using synthetic or otherwise authorised data.
6. Record the recovery point, checks performed, source revision, operator and any data loss. Reopen traffic only under the approved incident/recovery procedure.

## Current verification and limitations

A local synthetic drill uses Node 24 SQLite online backup against the live WAL database, opens the copy, checks `integrity_check`, `foreign_key_check`, every ordered migration record present in the checkout, and synthetic account/enquiry rows, then starts a fresh application process from the restored data directory. The operator restore command is also exercised with both an application-generated backup and a synthetic WAL database: it preserves rows and migration history, compares actual table, column, index and trigger structure with the recorded migration prefix, checks integrity and foreign keys, and refuses corrupt input, partial histories, missing schema objects, symlink targets and non-empty destinations without altering existing data. It uses SQLite's online backup API so committed WAL transactions are included. A separate test exercises the operator backup command against a synthetic WAL database, checks the published file, and verifies that insecure destinations are rejected. The application restore drill verifies password login, a preserved session, sales-role access to the restored staff queue, and retrieval of the synthetic enquiry. Neither test uses production data or validates financial-document retrieval, deployment permissions, backup encryption, off-host retention, recovery timing, or an approved RPO/RTO. No production database or production backup archive has been verified. The current in-process scheduler and rate limits assume one application process; do not add replicas against the SQLite file without an approved architecture change.

See [Invoice Studio OPERATIONS.md](../../invoice-studio/OPERATIONS.md) for the existing detailed SQLite backup and restore notes, [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) for migrations and retention, and [BLOCKERS.md](BLOCKERS.md) for the outstanding policy and hosting decisions.
