// Lost your phone (and your recovery codes)? Run this on the Studio PC to wipe the owner's sign-in
// credentials only: password, TOTP secret, recovery codes and sessions. All business data stays.
// Studio then shows first-run setup again, where you choose a new password and authenticator.
//
//   Stop Studio first, then:  node apps/studio/server/reset-auth.ts --yes
//
// The reset is written to the audit log. Anyone who can run this already has the database file, so it
// adds no new risk; keep your PC account protected.
import { existsSync } from 'node:fs';
import { loadDotEnv, resolveConfig } from './config.ts';
import { openDb, migrate, tx, run, one } from './db.ts';
import { audit } from './audit.ts';

loadDotEnv();
const config = resolveConfig();

if (!process.argv.includes('--yes')) {
  console.log('This wipes the Studio owner password, authenticator (TOTP) secret, recovery codes and sessions.');
  console.log(`Database: ${config.dbPath}`);
  console.log('Business data (leads, clients, quotes, invoices, projects) is not touched.');
  console.log('Stop Studio, then run again with --yes to continue.');
  process.exit(1);
}
if (!existsSync(config.dbPath)) {
  console.log(`No database at ${config.dbPath}. Nothing to reset.`);
  process.exit(0);
}

const db = openDb(config.dbPath);
migrate(db);
const users = one<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM users')?.n ?? 0;
tx(db, () => {
  run(db, 'DELETE FROM sessions');
  run(db, 'DELETE FROM recovery_codes');
  run(db, 'DELETE FROM users');
  audit(db, new Date().toISOString(), { actor: null, action: 'auth_reset', targetType: 'user', details: { count: users, reason_code: 'reset-auth script' } });
});
db.close();
console.log(`Owner credentials wiped (${users} account${users === 1 ? '' : 's'}). Start Studio and complete setup again.`);
