import { pool } from '../src/db/pool';

// Creates one SILENT student for the cron test — a student with a fee bill
// and an OLD deposit (15 days ago). Uses INSERT only, never UPDATE, so the
// append-only trigger on ledger_entries is not violated.
async function main() {
  const school = await pool.query(
    `SELECT school_id FROM schools WHERE name = 'Kwa Njenga Primary' LIMIT 1`,
  );
  if (school.rows.length === 0) {
    throw new Error('No school — run `pnpm seed:retention-demo` first.');
  }
  const schoolId = school.rows[0].school_id;

  const term = await pool.query(
    `SELECT term_id FROM academic_terms WHERE school_id = $1 AND is_active = true LIMIT 1`,
    [schoolId],
  );
  const termId = term.rows[0].term_id;

  const grade = await pool.query(
    `SELECT grade_level_id FROM grade_levels WHERE code = 'LOWER_PRIMARY' LIMIT 1`,
  );
  const gradeId = grade.rows[0].grade_level_id;

  const fs = await pool.query(
    `SELECT fee_structure_id, amount_minor FROM fee_structures
     WHERE school_id = $1 AND term_id = $2 AND grade_level_id = $3 LIMIT 1`,
    [schoolId, termId, gradeId],
  );
  const fsId = fs.rows[0].fee_structure_id;
  const fsAmount = Number(fs.rows[0].amount_minor);

  const s = await pool.query(
    `INSERT INTO students (school_id, admission_no, name, grade_level_id)
     VALUES ($1, 'ADM999', 'Silent Parent Test', $2) RETURNING student_id`,
    [schoolId, gradeId],
  );
  const studentId = s.rows[0].student_id;

  await pool.query(
    `INSERT INTO fee_bills (student_id, term_id, fee_structure_id, amount_minor)
     VALUES ($1, $2, $3, $4)`,
    [studentId, termId, fsId, fsAmount],
  );

  const p = await pool.query(
    `INSERT INTO incoming_payments
       (school_id, business_short_code, external_ref, amount_minor, payer_phone, account_reference)
     VALUES ($1, '123456', 'SILENT-TEST-001', 500, '254700000888', 'ADM999')
     RETURNING payment_id`,
    [schoolId],
  );
  const paymentId = p.rows[0].payment_id;

  const a = await pool.query(
    `INSERT INTO payment_allocations (payment_id, student_id, amount_minor)
     VALUES ($1, $2, 500) RETURNING allocation_id`,
    [paymentId, studentId],
  );
  const allocationId = a.rows[0].allocation_id;

  // Explicit created_at on INSERT is allowed (append-only blocks UPDATE/DELETE only).
  await pool.query(
    `INSERT INTO ledger_entries
       (school_id, student_id, entry_type, amount_minor, payment_allocation_id, created_at)
     VALUES ($1, $2, 'DEPOSIT', 500, $3, now() - interval '15 days')`,
    [schoolId, studentId, allocationId],
  );

  console.log(
    `SILENT student created: student_id=${studentId} phone=254700000888 balance=${fsAmount - 500}`,
  );
  await pool.end();
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});