import { execFileSync } from 'node:child_process';

export default async function globalSetup() {
  // Wipe + reseed the DB with the demo school + bursar + students.
  // Reuses the seed script from scripts/ — same state as `pnpm seed:retention-demo`.
  execFileSync('pnpm', ['seed:retention-demo'], {
    cwd: '..',
    stdio: 'inherit',
    shell: true, // Windows needs `shell: true` for pnpm.cmd
  });
}