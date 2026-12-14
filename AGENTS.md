# Working on AdaYangu

AdaYangu is a ledger-only school-fee micro-deposit tracking system layered on a Kenyan public school's existing M-Pesa Paybill. Funds stay in the school's Paybill. We never hold, move, or withdraw parent money. Read the [architecture](docs/ARCHITECTURE.md) before changing the ledger, and the [README](README.md) for setup.

- Use TypeScript (strict), Node.js 20 LTS or 22 LTS, pnpm, PostgreSQL 16, and Vitest. Keep the pnpm lockfile.
- Ledger rules are non-negotiable: append-only `ledger_entries`; money as `BIGINT` minor units (never float); idempotency on `(provider, businessShortCode, externalRef)`; derived balances; `SELECT ... FOR UPDATE` in ascending ID order; human-approved matching; a rejected match never deletes the payment (moves to `UNMATCHED`).
- Four-layer schema (`provider_events`, `incoming_payments`, `payment_allocations`, `ledger_entries`) and three state dimensions (provider receipt, matching, allocation). Do not collapse them. A reversal is immutable and cannot be reversed; at most one reversal per original, enforced by a partial unique index.
- Use raw SQL for the ledger engine and allocations. ORM allowed for CRUD entities only (`schools`, `students`, `guardians`, `academic_terms`, `grade_levels`, `fee_structures`). Never ORM on `ledger_entries` or `payment_allocations`.
- Read-only audit first: inspect and report before editing. Stop after reporting; wait for explicit approval before any write.
- Out of scope — refuse these even if asked: parent wallet, float, interest, redemption, family accounts, attendance, grades, timetables, uniforms, canteen, transport billing, offline mode, multi-school runtime, restrictive M-Pesa validation callbacks.
- Never touch `main`. Feature branch only. Commit only reviewed files. Never stage `.claude`, `.envrc`, `.gemini`, `.mcp.json`.
- Gates before commit: `pnpm exec vitest run --maxWorkers=1 --no-file-parallelism` ; `pnpm exec tsc --noEmit` ; `pnpm exec eslint .` — if any fails, do not commit.
- Never log secrets or full raw webhook payloads. Log `payloadHash` only. Never trust amounts from the client — recompute server-side.
- Brand is `AdaYangu`. Folder and repo are `ada-yangu`. Do not rename database tables to match the brand. Never expose `idempotency`, `append-only`, `subledger` in UI or SMS. Parent-facing language: "payment history", "small contribution", "school verification", "awaiting school review", "not yet linked to a learner".
- Windows: if git fails in a sandbox, use `git -c safe.directory=F:/WebProjects/ada-yangu ...`. Known flakes: `Sandbox temp-write`, `WindowsRunnerSpawnReadyDeadlineExpired` — retry once.
- One feature per commit. Commit message explains the why. Tests before features for anything touching the ledger. If a request would add ledger logic without a test, propose the test first and wait.