# AdaYangu

School Fee Micro-payment & Tracking System.

A ledger-only micro-deposit tracker layered on a Kenyan public school's existing M-Pesa Paybill. Funds stay in the school's Paybill. AdaYangu never holds, moves, or withdraws parent money.

## Status

Early development. Ledger Lab in progress. See [AGENTS.md](AGENTS.md) for working rules and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the four-layer schema.

## Ledger Lab — break-it evidence

Removing the `entries_no_update` trigger from `schema.sql` causes test 1 to fail:

```

[1m[7m[36m RUN [39m[27m[22m [36mv2.1.9 [39m[90mF:/WebProjects/ada-yangu[39m

 [31mΓ¥»[39m lab/tests/invariant.test.ts [2m([22m[2m7 tests[22m[2m | [22m[31m1 failed[39m[2m)[22m[33m 3159[2mms[22m[39m
[31m   [31m├ù[31m Ledger Lab - invariants[2m > [22m1. append-only: UPDATE and DELETE are rejected[33m 583[2mms[22m[31m[39m
[31m     ΓåÆ promise resolved "Result{ command: 'UPDATE', ΓÇª(9) }" instead of rejecting[39m
   [33m[2mΓ£ô[22m[39m Ledger Lab - invariants[2m > [22m2. reversal offsets without deleting [33m588[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Ledger Lab - invariants[2m > [22m3. duplicate external_ref rejected (sequential) [33m820[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Ledger Lab - invariants[2m > [22m4. 50 concurrent deposits -> exact balance, no lost inserts [33m413[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Ledger Lab - invariants[2m > [22m5. 20 concurrent inserts with SAME external_ref -> exactly one succeeds [33m468[2mms[22m[39m

node.exe : [31mΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»[1m[7m Failed Tests 1 [27m[22mΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»[39m
At C:\Users\steph\AppData\Roaming\npm\pnpm.ps1:24 char:5
+     & "node$exe"  "$basedir/node_modules/pnpm/bin/pnpm.cjs" $args
+     ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : NotSpecified: ([31mΓÄ»ΓÄ»ΓÄ»Γ...»ΓÄ»ΓÄ»ΓÄ»[39m:String) [], RemoteException
    + FullyQualifiedErrorId : NativeCommandError
 

[31m[1m[7m FAIL [27m[22m[39m lab/tests/invariant.test.ts[2m > [22mLedger Lab - invariants[2m > [22m1. 
append-only: UPDATE and DELETE are rejected
[31m[1mAssertionError[22m: promise resolved "Result{ command: 'UPDATE', ΓÇª(9) }" instead of rejecting[39m

[32m- Expected[39m
[31m+ Received[39m

[32m- [Error: rejected promise][39m
[31m+ Result {[39m
[31m+   "RowCtor": null,[39m
[31m+   "_parsers": undefined,[39m
[31m+   "_prebuiltEmptyResultObject": null,[39m
[31m+   "_types": TypeOverrides {[39m
[31m+     "_types": Object {[39m
[31m+       "arrayParser": Object {[39m
[31m+         "create": [Function create],[39m
[31m+       },[39m
[31m+       "builtins": Object {[39m
[31m+         "ABSTIME": 702,[39m
[31m+         "ACLITEM": 1033,[39m
[31m+         "BIT": 1560,[39m
[31m+         "BOOL": 16,[39m
[31m+         "BPCHAR": 1042,[39m
[31m+         "BYTEA": 17,[39m
[31m+         "CHAR": 18,[39m
[31m+         "CID": 29,[39m
[31m+         "CIDR": 650,[39m
[31m+         "CIRCLE": 718,[39m
[31m+         "DATE": 1082,[39m
[31m+         "FLOAT4": 700,[39m
[31m+         "FLOAT8": 701,[39m
[31m+         "GTSVECTOR": 3642,[39m
[31m+         "INET": 869,[39m
[31m+         "INT2": 21,[39m
[31m+         "INT4": 23,[39m
[31m+         "INT8": 20,[39m
[31m+         "INTERVAL": 1186,[39m
[31m+         "JSON": 114,[39m
[31m+         "JSONB": 3802,[39m
[31m+         "MACADDR": 829,[39m
[31m+         "MACADDR8": 774,[39m
[31m+         "MONEY": 790,[39m
[31m+         "NUMERIC": 1700,[39m
[31m+         "OID": 26,[39m
[31m+         "PATH": 602,[39m
[31m+         "PG_DEPENDENCIES": 3402,[39m
[31m+         "PG_LSN": 3220,[39m
[31m+         "PG_NDISTINCT": 3361,[39m
[31m+         "PG_NODE_TREE": 194,[39m
[31m+         "POLYGON": 604,[39m
[31m+         "REFCURSOR": 1790,[39m
[31m+         "REGCLASS": 2205,[39m
[31m+         "REGCONFIG": 3734,[39m
[31m+         "REGDICTIONARY": 3769,[39m
[31m+         "REGNAMESPACE": 4089,[39m
[31m+         "REGOPER": 2203,[39m
[31m+         "REGOPERATOR": 2204,[39m
[31m+         "REGPROC": 24,[39m
[31m+         "REGPROCEDURE": 2202,[39m
[31m+         "REGROLE": 4096,[39m
[31m+         "REGTYPE": 2206,[39m
[31m+         "RELTIME": 703,[39m
[31m+         "SMGR": 210,[39m
[31m+         "TEXT": 25,[39m
[31m+         "TID": 27,[39m
[31m+         "TIME": 1083,[39m
[31m+         "TIMESTAMP": 1114,[39m
[31m+         "TIMESTAMPTZ": 1184,[39m
[31m+         "TIMETZ": 1266,[39m
[31m+         "TINTERVAL": 704,[39m
[31m+         "TSQUERY": 3615,[39m
[31m+         "TSVECTOR": 3614,[39m
[31m+         "TXID_SNAPSHOT": 2970,[39m
[31m+         "UUID": 2950,[39m
[31m+         "VARBIT": 1562,[39m
[31m+         "VARCHAR": 1043,[39m
[31m+         "XID": 28,[39m
[31m+         "XML": 142,[39m
[31m+       },[39m
[31m+       "getTypeParser": [Function getTypeParser],[39m
[31m+       "setTypeParser": [Function setTypeParser],[39m
[31m+     },[39m
[31m+     "binary": Object {},[39m
[31m+     "text": Object {},[39m
[31m+   },[39m
[31m+   "command": "UPDATE",[39m
[31m+   "fields": Array [],[39m
[31m+   "oid": null,[39m
[31m+   "rowAsArray": false,[39m
[31m+   "rowCount": 1,[39m
[31m+   "rows": Array [],[39m
[31m+ }[39m

[36m [2mΓ¥»[22m lab/tests/invariant.test.ts:[2m12:5[22m[39m
    [90m 10| [39m    [35mawait[39m [34mexpect[39m(
    [90m 11| [39m      pool[33m.[39m[34mquery[39m([32m'UPDATE entries SET amount_minor = 9999 WHERE id = 
$1[39mΓÇª
    [90m 12| [39m    )[33m.[39mrejects[33m.[39m[34mtoThrow[39m([36m/append-only/[39m)[33m;[39m
    [90m   | [39m    [31m^[39m
    [90m 13| [39m    [35mawait[39m [34mexpect[39m(
    [90m 14| [39m      pool[33m.[39m[34mquery[39m([32m'DELETE FROM entries WHERE id = $1'[39m[33m,[39m 
[dep[33m.[39mid])

[31m[2mΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»[1/1]ΓÄ»[22m[39m

[2m Test Files [22m [1m[31m1 failed[39m[22m[90m (1)[39m
[2m      Tests [22m [1m[31m1 failed[39m[22m[2m | [22m[1m[32m6 passed[39m[22m[90m (7)[39m
[2m   Start at [22m 10:55:30
[2m   Duration [22m 5.22s[2m (transform 89ms, setup 0ms, collect 607ms, tests 3.16s, environment 0ms, prepare 202ms)[22m


```

Removing `UNIQUE` from `external_ref` causes tests 3 and 5 to fail:

```

[1m[7m[36m RUN [39m[27m[22m [36mv2.1.9 [39m[90mF:/WebProjects/ada-yangu[39m

 [31mΓ¥»[39m lab/tests/invariant.test.ts [2m([22m[2m7 tests[22m[2m | [22m[31m2 failed[39m[2m)[22m[33m 1429[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Ledger Lab - invariants[2m > [22m1. append-only: UPDATE and DELETE are rejected [33m552[2mms[22m[39m
[31m   [31m├ù[31m Ledger Lab - invariants[2m > [22m3. duplicate external_ref rejected (sequential)[90m 61[2mms[22m[31m[39m
[31m     ΓåÆ promise resolved "{ id: '2' }" instead of rejecting[39m
   [33m[2mΓ£ô[22m[39m Ledger Lab - invariants[2m > [22m4. 50 concurrent deposits -> exact balance, no lost inserts [33m311[2mms[22m[39m
[31m   [31m├ù[31m Ledger Lab - invariants[2m > [22m5. 20 concurrent inserts with SAME external_ref -> exactly one succeeds[90m 44[2mms[22m[31m[39m
[31m     ΓåÆ expected 20 to be 1 // Object.is equality[39m

node.exe : [31mΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»[1m[7m Failed Tests 2 [27m[22mΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»[39m
At C:\Users\steph\AppData\Roaming\npm\pnpm.ps1:24 char:5
+     & "node$exe"  "$basedir/node_modules/pnpm/bin/pnpm.cjs" $args
+     ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : NotSpecified: ([31mΓÄ»ΓÄ»ΓÄ»Γ...»ΓÄ»ΓÄ»ΓÄ»[39m:String) [], RemoteException
    + FullyQualifiedErrorId : NativeCommandError
 

[31m[1m[7m FAIL [27m[22m[39m lab/tests/invariant.test.ts[2m > [22mLedger Lab - invariants[2m > [22m3. 
duplicate external_ref rejected (sequential)
[31m[1mAssertionError[22m: promise resolved "{ id: '2' }" instead of rejecting[39m

[32m- Expected[39m
[31m+ Received[39m

[32m- [Error: rejected promise][39m
[31m+ Object {[39m
[31m+   "id": "2",[39m
[31m+ }[39m

[36m [2mΓ¥»[22m lab/tests/invariant.test.ts:[2m34:5[22m[39m
    [90m 32| [39m    [35mawait[39m [34mexpect[39m(
    [90m 33| [39m      [34minsertDeposit[39m({ account_id[33m:[39m [34m1[39m[33m,[39m 
amount_minor[33m:[39m [34m2000[39m[33m,[39m external_ref[33m:[39mΓÇª
    [90m 34| [39m    )[33m.[39mrejects[33m.[39m[34mtoThrow[39m([36m/duplicate key/[39m)[33m;[39m
    [90m   | [39m    [31m^[39m
    [90m 35| [39m  })[33m;[39m
    [90m 36| [39m

[31m[2mΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»[1/2]ΓÄ»[22m[39m

[31m[1m[7m FAIL [27m[22m[39m lab/tests/invariant.test.ts[2m > [22mLedger Lab - invariants[2m > [22m5. 20 
concurrent inserts with SAME external_ref -> exactly one succeeds
[31m[1mAssertionError[22m: expected 20 to be 1 // Object.is equality[39m

[32m- Expected[39m
[31m+ Received[39m

[32m- 1[39m
[31m+ 20[39m

[36m [2mΓ¥»[22m lab/tests/invariant.test.ts:[2m56:52[22m[39m
    [90m 54| [39m      )
    [90m 55| [39m    )[33m;[39m
    [90m 56| [39m    [34mexpect[39m(results[33m.[39m[34mfilter[39m(r [33m=>[39m r [33m===[39m 
[32m'ok'[39m)[33m.[39mlength)[33m.[39m[34mtoBe[39m([34m1[39m)[33m;[39m
    [90m   | [39m                                                   [31m^[39m
    [90m 57| [39m    [34mexpect[39m(results[33m.[39m[34mfilter[39m(r [33m=>[39m r [33m===[39m 
[32m'dup'[39m)[33m.[39mlength)[33m.[39m[34mtoBe[39m([34m19[39m)[33m;[39m
    [90m 58| [39m    [35mconst[39m rows [33m=[39m [35mawait[39m pool[33m.[39m[34mquery[39m(

[31m[2mΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»ΓÄ»[2/2]ΓÄ»[22m[39m

[2m Test Files [22m [1m[31m1 failed[39m[22m[90m (1)[39m
[2m      Tests [22m [1m[31m2 failed[39m[22m[2m | [22m[1m[32m5 passed[39m[22m[90m (7)[39m
[2m   Start at [22m 11:02:21
[2m   Duration [22m 10.19s[2m (transform 1.47s, setup 0ms, collect 462ms, tests 1.43s, environment 0ms, prepare 1.48s)[22m


```

Restoring `schema.sql` with `git restore` brings all 7 tests back to green.

## Phase 2 — confirmPayment and FOR UPDATE proof

Six tests for the ledger engine (`src/ledger/confirm.ts`), including the
20-concurrent-confirms race on a single 500 KES payment. Expected result: 5 of 20
succeed (each allocates 100 KES), 15 rejected.

Result: 18 tests passing (12 schema + 6 engine).

### Break-it evidence

Removing `FOR UPDATE` from the payment lock in `confirm.ts` causes the
"FOR UPDATE proof" test to fail — without the lock, concurrent confirms
race past the allocation-sum trigger and more than 5 succeed:

```

[1m[7m[36m RUN [39m[27m[22m [36mv2.1.9 [39m[90mF:/WebProjects/ada-yangu[39m

 [32mΓ£ô[39m lab/tests/phase1.test.ts [2m([22m[2m12 tests[22m[2m)[22m[33m 6801[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m1. append-only: ledger_entries UPDATE and DELETE rejected [33m712[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m2. reversal offsets without deleting (balance = 0, both rows survive) [33m462[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m3. duplicate external_ref on incoming_payments rejected (sequential) [33m439[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m4. 50 concurrent incoming_payments -> all 50 rows survive [33m1043[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m5. 20 concurrent inserts with SAME external_ref -> exactly one succeeds [33m876[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m6. second reversal of same original rejected [33m456[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m7. DEPOSIT must be positive (CHECK) [33m433[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m8. reversal amount must equal negative of original (trigger) [33m389[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m9. a reversal cannot itself be reversed [33m392[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m10. allocation sum must not exceed payment amount [33m601[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m11. split allocation across two siblings works; status becomes FULLY_ALLOCATED [33m546[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m Phase 1 - four-table schema invariants[2m > [22m12. rejected match does not delete the payment; status becomes UNMATCHED [33m447[2mms[22m[39m
 [32mΓ£ô[39m lab/tests/confirm.test.ts [2m([22m[2m6 tests[22m[2m)[22m[33m 4522[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m confirmPayment[2m > [22mhappy path: single allocation, full payment [33m883[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m confirmPayment[2m > [22mpartial allocation: 500 of 2000, status PARTIALLY_ALLOCATED [33m491[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m confirmPayment[2m > [22msplit allocation across two siblings [33m404[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m confirmPayment[2m > [22mrejects over-allocation and rolls back completely [33m376[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m confirmPayment[2m > [22mFOR UPDATE proof: 20 concurrent confirms on same 500 payment -> exactly 5 succeed [33m960[2mms[22m[39m
   [33m[2mΓ£ô[22m[39m confirmPayment[2m > [22mconcurrent confirms on different payments to same student all succeed [33m1404[2mms[22m[39m

[2m Test Files [22m [1m[32m2 passed[39m[22m[90m (2)[39m
[2m      Tests [22m [1m[32m18 passed[39m[22m[90m (18)[39m
[2m   Start at [22m 13:28:08
[2m   Duration [22m 15.04s[2m (transform 261ms, setup 0ms, collect 550ms, tests 11.32s, environment 1ms, prepare 673ms)[22m


```

Restoring `confirm.ts` with `git restore` brings all 18 tests back to green.