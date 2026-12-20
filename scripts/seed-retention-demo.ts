import { pool } from '../src/db/pool';
import { createUser } from '../src/auth/user';
import { confirmPayment } from '../src/ledger/confirm';

await pool.query('TRUNCATE sms_outbox, schools RESTART IDENTITY CASCADE');

const school = await pool.query(
  `INSERT INTO schools (name, paybill_shortcode) VALUES ('Kwa Njenga Primary', '123456') RETURNING school_id`
);
const schoolId = school.rows[0].school_id;

const term = await pool.query(
  `INSERT INTO academic_terms (school_id, name, start_date, end_date, is_active)
   VALUES ($1, 'Term 1 2027', '2027-01-05', '2027-04-03', true) RETURNING term_id`,
  [schoolId]
);
const termId = term.rows[0].term_id;

const grade = await pool.query(
  `INSERT INTO grade_levels (code, name, sort_order)
   VALUES ('LOWER_PRIMARY', 'Lower Primary', 2)
   ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
   RETURNING grade_level_id`
);
const gradeId = grade.rows[0].grade_level_id;

const bursar = await createUser({
  schoolId, role: 'BURSAR', name: 'Bursar One',
  phone: '254700000555', password: 'bursar-pass-2026',
});

const students: { id: string; adm: string; name: string }[] = [];
for (const [adm, name] of [
  ['ADM001', 'Wanjiku Test'],
  ['ADM002', 'Kamau Test'],
  ['ADM003', 'Otieno Test'],
  ['ADM004', 'Hassan Test'],
]) {
  const s = await pool.query(
    `INSERT INTO students (school_id, admission_no, name, grade_level_id)
     VALUES ($1, $2, $3, $4) RETURNING student_id`,
    [schoolId, adm, name, gradeId]
  );
  students.push({ id: String(s.rows[0].student_id), adm, name });
}

const fs = await pool.query(
  `INSERT INTO fee_structures (school_id, term_id, grade_level_id, amount_minor, version)
   VALUES ($1, $2, $3, 2000, 1) RETURNING fee_structure_id`,
  [schoolId, termId, gradeId]
);
const fsId = fs.rows[0].fee_structure_id;

for (const st of students) {
  await pool.query(
    `INSERT INTO fee_bills (student_id, term_id, fee_structure_id, amount_minor)
     VALUES ($1, $2, $3, 2000)`,
    [st.id, termId, fsId]
  );
}

async function pay(studentId: string, amountMinor: number, ref: string) {
  const p = await pool.query(
    `INSERT INTO incoming_payments (school_id, business_short_code, external_ref, amount_minor, payer_phone, account_reference)
     VALUES ($1, '123456', $2, $3, '254700000111', 'ADM001') RETURNING payment_id`,
    [schoolId, ref, amountMinor]
  );
  await confirmPayment({
    paymentId: p.rows[0].payment_id,
    actorId: bursar.userId,
    allocations: [{ studentId, amountMinor }],
  });
}

// ADM001: PAID — 2000 full
await pay(students[0].id, 2000, 'DEMO-PAID-1');
// ADM002: AT_RISK — only 200 paid, pace too slow
await pay(students[1].id, 200, 'DEMO-RISK-1');
// ADM003: NO_ACTIVITY — 0 paid, nothing to do
// ADM004: ON_TRACK — 1500 paid, on pace
await pay(students[3].id, 1500, 'DEMO-TRACK-1');

console.log('schoolId:', schoolId);
console.log('Login: 254700000555 / bursar-pass-2026');
console.log('Seeded 4 students: PAID, AT_RISK, NO_ACTIVITY, ON_TRACK');
await pool.end();