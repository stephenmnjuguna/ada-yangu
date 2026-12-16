# AdaYangu web

Frontend for AdaYangu, the school fee micro-payment tracker. A separate
Vite + React 18 + TypeScript + Tailwind app that talks to the backend in
the repository root.

The login flow is wired to the backend auth routes (`/api/auth/*`):
signing in sets an HttpOnly session cookie, and protected pages redirect
to `/login` until `/api/auth/me` confirms a session. The queue, payment
detail and statement pages still render empty states — each has a `TODO`
comment where its fetch will go (Chunks E and F).

## Run the dev server

Requires Node.js 20 LTS or 22 LTS and pnpm. From this `web/` directory:

```sh
pnpm install
pnpm dev
```

Then open http://localhost:5173 in a browser. In dev, requests to `/api`
are proxied to the backend at `http://localhost:3000` (see
`vite.config.ts`), so the backend must be running for API calls to work
once they are wired up.

## Build

```sh
pnpm build      # typechecks, then builds the production bundle into dist/
pnpm preview    # serves the production build locally
pnpm typecheck  # typecheck only
```

## Environment variables

| Variable            | Required | Meaning                                                        |
| ------------------- | -------- | -------------------------------------------------------------- |
| `VITE_API_BASE_URL` | No       | Base URL prepended to API calls, e.g. `https://api.example.com`. Empty (the default) means same-origin, which uses the dev proxy above. |
| `VITE_SCHOOL_ID`    | No       | School ID sent as `schoolId` on login. Defaults to `1`.         |

Set it in a `.env.local` file in this directory (git-ignored), for example:

```sh
VITE_API_BASE_URL=http://localhost:3000
```

## Routes

| Path                 | Page              | Who                                       |
| -------------------- | ----------------- | ----------------------------------------- |
| `/login`             | LoginPage         | School bursar                             |
| `/queue`             | QueuePage         | Bursar daily queue of payments to review  |
| `/payments/:paymentId` | PaymentDetailPage | Link one payment to learner(s) and confirm |
| `/statement/:token`  | StatementPage     | Parent read-only payment history          |
| anything else        | NotFoundPage      | —                                         |

## Notes

- Amounts from the backend are whole KES units despite the `amountMinor`
  field name (2000 means KES 2,000). `src/lib/format.ts` formats them and
  must never divide by 100.
- No external fonts, analytics or images — the header is a text wordmark.
  Pages are built to work at 375px wide on inexpensive phones.
