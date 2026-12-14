# Backups

Studio keeps the only copy of the business data on this laptop: leads, clients, quotes, invoices, projects,
generated websites and their photos. Much of it is personal data of clients and leads, covered by India's
Digital Personal Data Protection Act, 2023. Treat every copy with the same care as the laptop itself.

There are two kinds of backup.

| | Automatic backups | Encrypted export (`.aasb`) |
| --- | --- | --- |
| What | The database only | Database, website files and photos, `business.json` |
| Where | `studio-data/backups` on this laptop | Any folder you choose: a pendrive, a cloud folder |
| Encrypted | No | Yes, with your passphrase |
| Protects against | Mistakes (a deleted client, a wrong edit) | Losing, breaking or replacing the laptop |

## Automatic backups

When Studio starts and the newest backup is more than 24 hours old, it copies the database to
`studio-data/backups/studio-YYYYMMDD-HHMMSS.sqlite`. **Settings > Backups > Back up now** takes one at any
time. The newest 30 are kept.

These copies sit on the same disk and are not encrypted, so they do not help if the laptop is lost. Do not
copy the `backups` folder to a pendrive; use the encrypted export below instead.

To go back to one: stop Studio, copy the backup over `studio-data/studio.sqlite`, delete
`studio.sqlite-wal` and `studio.sqlite-shm` if they are there, and start Studio.

## Export an encrypted copy

Studio can keep running. Open PowerShell or Command Prompt in the repo folder and run (here `E:\` is the
pendrive):

```powershell
npm run studio:backup -- E:\
```

Type a passphrase of at least 12 characters, twice. Nothing appears on screen while you type. Studio writes
`E:\aa-studio-backup-YYYYMMDD-HHMM.aasb`, prints its size and records the export in the audit log. Wait for
"Encrypted backup written", then use **Eject** before you pull the pendrive out.

Without a folder, the file goes into the folder you ran the command from. The automatic backups folder is
not included.

The file is unreadable without the passphrase, and any change to it (a damaged pendrive, or someone
editing it) is detected when you restore. That makes it safe to upload to a cloud drive as well, as long
as the passphrase is a strong one.

The passphrase prompt needs a real terminal (PowerShell, Command Prompt or Windows Terminal; not the Git
Bash window). For a scheduled script, set the `STUDIO_BACKUP_PASSPHRASE` environment variable for that run
only. A value in a `.env` file is ignored on purpose.

## Restore a copy

Use this to move to a new laptop or server, or to recover after a loss.

1. Stop Studio: `npm run studio:stop` (or Ctrl+C in its window). The import refuses to run while Studio
   is running.
2. Run, with your file name:

   ```powershell
   npm run studio:restore -- E:\aa-studio-backup-20261214-1530.aasb
   ```

3. Type the passphrase. Studio decrypts the file, checks every byte and every file name, and runs SQLite's
   integrity check on the database. If anything is wrong (wrong passphrase, damaged file) it says so and
   changes nothing.
4. Your current data folder is moved to `studio-data.before-restore-YYYYMMDD-HHMMSS` next to it. It is
   never deleted. When you have checked the restored data, delete that folder yourself, because it holds
   client data too.
5. The `business.json` from the backup is saved as `studio-data/restored-business.json`, and the live
   `content/business.json` is left alone. To replace it as well, add `--business` to the command. The old
   one is then kept as `studio-data/business.before-restore-YYYYMMDD-HHMMSS.json`.
6. Start Studio and sign in with the password and authenticator app that were in use when the backup was
   made. If you no longer have them, run `npm run reset-auth -w @aa/studio -- --yes` and set up sign-in again.

On a new computer: install Node 24, get the repo, run `npm ci`, run the import, then `npm run studio`.

## The passphrase cannot be recovered

Nobody can open a backup without its passphrase: not you, not A&A Creations, not anyone else. There is no
reset. If the passphrase is lost, every backup made with it is useless.

- Use four or five unrelated words, or let a password manager make one.
- Keep it in a password manager, or on paper at home. Never on the pendrive or in the same bag.
- Each backup needs the passphrase it was made with. Using the same one every week is fine.
- If you think someone else knows it, use a new one from the next export on.

## Suggested routine

- **Every week**, for example on Friday evening, export to a pendrive.
- **Keep the pendrive somewhere other than the laptop**: at home if the laptop goes to the office, or the
  other way round, so one theft, fire or flood cannot take both.
- **Keep a few copies, not all of them**: the last four weekly files and one per month is plenty. Delete
  older ones; they still hold personal data you no longer need.
- **Every few months, test a restore** on another computer, or into a throwaway folder on this one
  (stop Studio first):

  ```powershell
  $env:STUDIO_DATA_DIR = "C:\Temp\restore-test"
  npm run studio:restore -- E:\aa-studio-backup-20261214-1530.aasb
  Remove-Item Env:STUDIO_DATA_DIR
  ```

  Then delete `C:\Temp\restore-test`.

## Technical notes

- File format: the magic text `AA-STUDIO-BACKUP` and a format version (1), so other files and files from a
  newer Studio get a clear message. Code and full layout: `server/backup-archive.ts`.
- Key: scrypt (N = 2^17, r = 8, p = 1) with a random salt. Cipher: AES-256-GCM with a random 12-byte IV.
  The whole header is authenticated together with the contents.
- Contents: `studio.sqlite` (a consistent `VACUUM INTO` snapshot), `business.json` and `sites/...`, packed
  and gzipped. A restore accepts no other paths.
- Everything is processed in memory. One backup can hold up to 2 GB of data (1 GB per file).
- The audit log records each export and import (file name and file count, never the passphrase).
