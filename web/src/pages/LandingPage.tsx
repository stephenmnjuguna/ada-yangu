import { Link } from 'react-router-dom';

interface StepItem {
  number: string;
  title: string;
  description: React.ReactNode;
  footnote?: string;
}

interface FeatureItem {
  title: string;
  tag: string;
  description: string;
}

const PARENT_STEPS: StepItem[] = [
  {
    number: '1',
    title: 'Send any small amount',
    description: (
      <>
        Pay starting from <strong>KES 5</strong> directly to the school&apos;s
        official M-Pesa Paybill. Enter the admission number your school uses for
        your child (e.g.{' '}
        <span className="font-mono text-xs font-semibold text-stone-900">
          ADM001
        </span>
        ) as the account reference.
      </>
    ),
    footnote:
      'Payments up to KES 100 are currently free on M-Pesa Paybill. This tariff is set by Safaricom and may change.',
  },
  {
    number: '2',
    title: 'The school confirms',
    description:
      'The bursar reviews incoming Paybill deposits in AdaYangu and confirms which learner’s fee account each payment belongs to.',
  },
  {
    number: '3',
    title: 'Track steady progress',
    description:
      'When a payment reaches the school’s Paybill, AdaYangu triggers an SMS confirmation (subject to mobile network delivery). Your school can show you your updated balance anytime.',
  },
];

const SCHOOL_FEATURES: FeatureItem[] = [
  {
    tag: 'Triage',
    title: 'A fast daily queue',
    description:
      'Most payments are confirmed with a single click. In the pilot we are targeting a few minutes a day for a busy class, while ambiguous entries stay flagged for human review.',
  },
  {
    tag: 'Integrity',
    title: 'A real append-only ledger',
    description:
      'Every deposit, reversal, and adjustment is recorded immutably. No row is ever deleted, and every balance is a derived sum — never a number that can drift.',
  },
  {
    tag: 'Retention',
    title: 'Support, not surveillance',
    description:
      'A supportive overview highlights which families are contributing steadily and which may need a check-in call — helping schools reach out rather than shame.',
  },
  {
    tag: 'Auditability',
    title: 'Records you can trace',
    description:
      'Every entry carries its M-Pesa receipt code, payer phone number, and timestamped audit trail so fee questions are answered from records, not memory.',
  },
];

const NON_GOALS = [
  {
    lead: 'We do not hold your money.',
    detail:
      'Every shilling goes straight to the school’s own M-Pesa Paybill. AdaYangu is a ledger and visibility layer, not a wallet.',
  },
  {
    lead: 'We do not withdraw or move funds.',
    detail:
      'The school receives and controls its fees directly through its existing bank or Paybill settlement setup.',
  },
  {
    lead: 'We do not charge parents to pay fees.',
    detail:
      'Any M-Pesa transaction charge is determined solely by Safaricom, never by AdaYangu.',
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-stone-900 antialiased">
      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-b from-emerald-50/90 via-emerald-50/40 to-white">
          <div className="container-page py-12 sm:py-20">
            <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-800 shadow-xs">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-emerald-600"
                  />
                  School Fee Micro-Payment &amp; Ledger System
                </div>

                <h1 className="mt-4 text-4xl font-bold tracking-tight text-stone-950 sm:text-5xl lg:leading-[1.12]">
                  Ada yako, kwa uwazi.
                </h1>

                <p className="mt-4 max-w-2xl text-lg leading-relaxed text-stone-700">
                  Small contributions. Clear records. Visible progress.
                  AdaYangu helps parents and public schools track incremental
                  school fee deposits — while every shilling stays in the
                  school&apos;s own M-Pesa Paybill.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Link to="/login" className="btn-primary">
                    Bursar login
                  </Link>
                  <a href="#how" className="btn-secondary">
                    How it works
                  </a>
                </div>

                <p className="mt-4 text-xs text-stone-500">
                  Built for public schools in Kenya &bull; Zero custody of funds
                </p>
              </div>

              {/* Illustrative Sample Card */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                        Sample Flow (Illustrative)
                      </p>
                      <p className="text-sm font-semibold text-stone-950">
                        Example Ref: ADM001 &bull; Term 1
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                      />
                      Example: Matched
                    </span>
                  </div>

                  <div className="mt-4 rounded-xl bg-stone-50 p-4 ring-1 ring-inset ring-stone-200/70">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs font-medium text-stone-600">
                        Example M-Pesa Deposit
                      </span>
                      <span className="font-mono text-xs text-stone-500">
                        Sample Code: QK84M29L1P
                      </span>
                    </div>
                    <p className="mt-1 text-2xl font-bold tracking-tight text-emerald-700">
                      + KES 50.00
                    </p>
                    <p className="mt-1 text-xs text-stone-600">
                      Paid directly to School Paybill &bull; Confirmed by Bursar
                    </p>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-stone-600">
                        Example Term Progress
                      </span>
                      <span className="font-semibold text-stone-900">
                        KES 1,850 / 3,000
                      </span>
                    </div>
                    <div
                      className="h-2 w-full overflow-hidden rounded-full bg-stone-100"
                      role="progressbar"
                      aria-valuenow={62}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Example term fee progress"
                    >
                      <div className="h-full w-[62%] rounded-full bg-emerald-600" />
                    </div>
                  </div>

                  <div className="mt-4 rounded-lg border border-emerald-100 bg-emerald-50/60 p-3 text-xs leading-relaxed text-emerald-950">
                    <span className="font-semibold">Sample SMS:</span>{' '}
                    &ldquo;AdaYangu: KES 50 received for ADM001. Total paid:
                    KES 1,850. Balance: KES 1,150.&rdquo;
                  </div>

                  <p className="mt-3 text-[11px] text-stone-500">
                    Illustrative figures only — not live account or payment data.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works — Parents */}
        <section
          id="how"
          className="section scroll-mt-16 border-t border-stone-100 bg-white"
        >
          <div className="container-page">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Simple &amp; Familiar
              </p>
              <h2 className="section-heading mt-1">
                How it works — for parents
              </h2>
              <p className="section-body">
                No new app. No digital wallet. You pay through your
                school&apos;s existing M-Pesa Paybill just as you always have.
              </p>
            </div>

            <ol className="mt-8 grid gap-6 sm:grid-cols-3">
              {PARENT_STEPS.map((step) => (
                <li
                  key={step.number}
                  className="card flex flex-col justify-between transition-shadow hover:shadow-sm"
                >
                  <div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">
                      {step.number}
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-stone-950">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-stone-700">
                      {step.description}
                    </p>
                  </div>

                  {step.footnote && (
                    <p className="mt-4 border-t border-stone-100 pt-3 text-xs leading-relaxed text-stone-500">
                      {step.footnote}
                    </p>
                  )}
                </li>
              ))}
            </ol>

            {/* Student Protection Notice */}
            <div
              role="note"
              className="mt-10 flex gap-3.5 rounded-xl border border-amber-200 bg-amber-50/90 p-4 sm:p-6"
            >
              <div
                aria-hidden="true"
                className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-200/80 text-xs font-bold text-amber-900"
              >
                !
              </div>
              <div>
                <p className="text-sm font-semibold text-amber-950">
                  No learner is sent home for fees.
                </p>
                <p className="mt-1 text-sm leading-relaxed text-amber-900">
                  AdaYangu makes small contributions visible and accountable.
                  It does not decide who attends school — the school makes that
                  decision, in line with Kenyan law.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* For Schools */}
        <section className="section border-t border-stone-100 bg-stone-50">
          <div className="container-page">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Built for School Bursars
              </p>
              <h2 className="section-heading mt-1">For schools</h2>
              <p className="section-body">
                The bursar sees a daily queue of payments, each classified by
                confidence so routine entries clear quickly while exceptions get
                attention:
              </p>

              {/* Confidence Legend */}
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-medium text-emerald-900">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-emerald-600"
                  />
                  Green: Admission number matches learner
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-medium text-amber-900">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-amber-500"
                  />
                  Amber: Prior payer phone history
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 font-medium text-rose-900">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-rose-600"
                  />
                  Red: Unmatched — needs follow-up
                </span>
              </div>
            </div>

            <div className="mt-8 grid gap-5 sm:grid-cols-2">
              {SCHOOL_FEATURES.map((feature) => (
                <div
                  key={feature.title}
                  className="card transition-shadow hover:shadow-sm"
                >
                  <span className="inline-block rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-stone-600">
                    {feature.tag}
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-stone-950">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-stone-700">
                    {feature.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Trust & Boundaries */}
        <section className="section border-t border-stone-100 bg-white">
          <div className="container-page">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Clear Boundaries
              </p>
              <h2 className="section-heading mt-1">
                What AdaYangu does not do
              </h2>
              <ul className="mt-6 space-y-4 text-stone-700">
                {NON_GOALS.map((item) => (
                  <li
                    key={item.lead}
                    className="flex items-start gap-3 rounded-lg border border-stone-100 bg-stone-50/70 p-4"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800"
                    >
                      &times;
                    </span>
                    <span className="text-sm leading-relaxed">
                      <strong className="text-stone-950">{item.lead}</strong>{' '}
                      {item.detail}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-stone-200 bg-stone-50">
        <div className="container-page py-8 text-sm leading-relaxed text-stone-600">
          <p>
            <strong className="text-stone-950">AdaYangu</strong> — a school fee
            visibility project for public schools in Kenya.
          </p>
          <p className="mt-2 max-w-3xl">
            AdaYangu works only with participating schools. Ask your school
            whether it uses AdaYangu, and confirm the school&apos;s official
            M-Pesa Paybill number directly with the school office.
          </p>
          <p className="mt-2">
            Questions about fees or data? Speak to your school bursar.
          </p>
          <p className="mt-3 border-t border-stone-200/80 pt-3 text-xs text-stone-500">
            Not affiliated with Safaricom. M-Pesa is a trademark of Safaricom
            PLC.
          </p>
        </div>
      </footer>
    </div>
  );
}