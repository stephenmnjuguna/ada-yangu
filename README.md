# AdaYangu

School Fee Micro-payment & Tracking System.

A ledger-only micro-deposit tracker layered on a Kenyan public school's existing M-Pesa Paybill. Funds stay in the school's Paybill. AdaYangu never holds, moves, or withdraws parent money.

## Status

Early development. Ledger schema and the first ledger engine function are in place, with 18 passing invariant tests. See [AGENTS.md](AGENTS.md) for working rules and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the four-layer schema.

## Ledger Lab — one-table invariants (7 tests)

The original Ledger Lab ran against a single `entries` table to prove the ledger fundamentals before building the full schema. Seven tests:

1. append-only: UPDATE and DELETE rejected
2. reversal offsets without deleting
3. duplicate external_ref rejected (sequential)
4. 50 concurrent deposits -> exact balance, no lost inserts
5. 20 concurrent inserts with SAME external_ref -> exactly one succeeds
6. second reversal of same original rejected
7. sign CHECK: DEPOSIT positive, REVERSAL negative

These seven tests were later ported to the four-table schema (see Phase 1). The Lab itself was deleted.

### Break-it evidence (Ledger Lab)

**Removing the update trigger from `schema.sql` caused test 1 to fail with `1 failed | 6 passed (7)`** — the failing test was "append-only: UPDATE and DELETE are rejected" with error `promise resolved "Result{ command: 'UPDATE' ... }" instead of rejecting`.

**Removing `UNIQUE` from `external_ref` caused tests 3 and 5 to fail with `2 failed | 5 passed (7)`** — test 3 with `promise resolved "{ id: '2' }" instead of rejecting`, test 5 with `expected 20 to be 1`.

Restoring `schema.sql` with `git restore` brought all 7 back to green.

## Phase 1 — four-table schema (12 tests)

Migrations `001_org.sql` through `004_constraints.sql` create 14 tables:

- Organizational: schools, academic_terms, grade_levels, users, students, guardians, student_guardians
- Billing: fee_structures, fee_bills, fee_adjustments
- Financial ledger (four layers): provider_events, incoming_payments, payment_allocations, ledger_entries

The four financial tables carry three independent state dimensions (provider receipt, matching, allocation) and enforce the six ledger invariants at the database level via triggers and partial unique indexes.

Twelve tests in `lab/tests/phase1.test.ts` prove every invariant holds against the real schema. Run:

    pnpm exec vitest run --maxWorkers=1 --no-file-parallelism

Result: 18 tests passing (12 schema + 6 engine, see Phase 2).

## Phase 2 — confirmPayment (6 tests)

`src/ledger/confirm.ts` is the first ledger engine function. Given a pending payment and a list of student allocations, it:

1. Locks the payment row (`SELECT ... FOR UPDATE`)
2. Locks the affected student rows in ascending ID order (`SELECT ... FOR UPDATE`)
3. Inserts one `payment_allocations` row per allocation
4. Inserts one `ledger_entries` row (DEPOSIT) per allocation, linked via `payment_allocation_id`
5. Marks the payment `MATCHED` and `allocation_status` updates via the existing trigger

All in one transaction — any failure rolls back completely.

Six tests in `lab/tests/confirm.test.ts`:

1. Happy path — single allocation, full payment
2. Partial allocation — status becomes `PARTIALLY_ALLOCATED`
3. Split allocation across two siblings
4. Over-allocation rejected, transaction rolled back
5. 20 concurrent confirms on one 500 KES payment — exactly 5 succeed, 15 rejected
6. Concurrent confirms on different payments to the same student all succeed

### Concurrency evidence (not a payment-lock proof)

**What the test proves:** with 20 concurrent `confirmPayment` calls on a single 500 KES payment, each allocating 100 KES, exactly 5 succeed and 15 are rejected. Balance is exactly 500. No over-allocation. The 18-test suite is green.

**Honest note:** removing the **payment-level** `FOR UPDATE` alone does **not** cause this test to fail. The **student-row** `FOR UPDATE` lock serialises all 20 calls in this scenario, and the `validate_allocation_sum` database trigger catches over-allocation independently. Removing the payment lock and re-running still yields 18 passed.

The payment lock is an **early-rejection optimisation** — it lets the 15 losing transactions fail before doing the allocation insert and trigger work — not a correctness guarantee. Correctness is guaranteed by the database trigger regardless.

To prove that the payment lock specifically is needed would require a test where 20 concurrent confirms target 20 **different** students (so there is no student-lock contention). That discriminating test will be added when the ledger engine is hardened.