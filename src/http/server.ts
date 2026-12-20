import { app } from './app';
import { processOutboxLogOnly } from '../notify/outbox';

const PORT = Number(process.env.PORT ?? 3000);
const OUTBOX_INTERVAL_MS = 30_000;

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`AdaYangu API listening on http://localhost:${PORT}`);
});

// Outbox worker: every 30 s, try to drain pending SMS rows.
// Log-only sender for now — when a provider is wired, this same tick calls it.
// Errors are swallowed so the server never crashes on a bad SMS attempt.
setInterval(() => {
  void processOutboxLogOnly().catch((err) => {
    // eslint-disable-next-line no-console
    console.error('[outbox-worker]', err instanceof Error ? err.message : err);
  });
}, OUTBOX_INTERVAL_MS).unref();