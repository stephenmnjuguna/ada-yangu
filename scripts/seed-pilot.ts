import { pool } from '../src/db/pool';
import { createUser } from '../src/auth/user';

await pool.query('TRUNCATE sms_outbox, schools RESTART IDENTITY CASCADE');

const school = await pool.query(
  `INSERT INTO schools (name, paybill_shortcode)
   VALUES ('Kwa Njenga Primary', '123456') RETURNING school_id`
);
const schoolId = school.rows[0].school_id;

await createUser({
  schoolId,
  role: 'BURSAR',
  name: 'Bursar One',
  phone: '254700000555',
  password: 'bursar-pass-2026',
});

console.log('schoolId:', schoolId);
console.log('Login: phone 254700000555 / password bursar-pass-2026');
await pool.end();