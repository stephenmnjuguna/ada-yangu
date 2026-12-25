import { app } from './app';
import { processOutboxLogOnly } from '../notify/outbox';
import { runSilenceAlerts } from '../jobs/silence_alert';
import { pool } from '../db/pool';

const PORT = Number(process.env.PORT ?? 3000);
const OUTBOX_INTERVAL_MS = 30_000;
const SILENCE_CRON_ENABLED = process.env.SILENCE_CRON_ENABLED === 'true';
const SILENCE_CRON_INTERVAL_MS = Number(
  process.env.SILENCE_CRON_INTERVAL_MS ?? 24 * 60 * 60 * 1000,
);

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`AdaYangu API listening on http://localhost:${PORT}`);
});

// Outbox worker: every 30 s, drain pending SMS rows.
// Log-only sender for now — when a provider is wired, this same tick calls it.
// Errors are swallowed so the server never crashes on a bad SMS attempt.
setInterval(() => {
  void processOutboxLogOnly().catch((err) => {
    // eslint-disable-next-line no-console
    console.error('[outbox-worker]', err instanceof Error ? err.message : err);
  });
}, OUTBOX_INTERVAL_MS).unref();

// Silence-alert cron — opt-in via SILENCE_CRON_ENABLED=true.
// Off by default so dev runs, tests and demos never queue nudges automatically.
// A bursar can still send manually from the /retention page at any time.
if (SILENCE_CRON_ENABLED) {
  // eslint-disable-next-line no-console
  console.log(
    `[silence-cron] enabled — runs every ${Math.round(SILENCE_CRON_INTERVAL_MS / 1000)}s`,
  );

  const runForAllSchools = async () => {
    try {
      const schools = await pool.query('SELECT school_id, name FROM schools');
      for (const row of schools.rows) {
        try {
          const result = await runSilenceAlerts(String(row.school_id));
          // eslint-disable-next-line no-console
          console.log(
            `[silence-cron] school ${row.school_id} (${row.name}): scanned=${result.scanned} enqueued=${result.enqueued} cooldown=${result.skippedCooldown} no-phone=${result.skippedNoPhone}`,
          );
        } catch (err) {
          // eslint-disable-next-line no-console
          console.error(
            `[silence-cron] school ${row.school_id} failed:`,
            err instanceof Error ? err.message : err,
          );
        }
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(
        '[silence-cron] schools query failed:',
        err instanceof Error ? err.message : err,
      );
    }
  };

  setInterval(() => {
    void runForAllSchools();
  }, SILENCE_CRON_INTERVAL_MS).unref();
}