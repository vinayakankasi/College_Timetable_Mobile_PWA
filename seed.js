// Creates the database + tables (schema.sql) and fills sample data. Run: node seed.js
const mysql = require('mysql2/promise'), bcrypt = require('bcryptjs'), fs = require('fs');
(async () => {
  const c = await mysql.createConnection({ host: 'localhost', user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '', multipleStatements: true });
  await c.query('DROP DATABASE IF EXISTS college_tt');
  await c.query(fs.readFileSync(__dirname + '/schema.sql', 'utf8'));
  await c.query('USE college_tt');
  await c.query("INSERT INTO classes(name,incharge_id) VALUES ('II CSE-A','s2'),('II CSE-B','s3')");   // class in-charges

  const users = [
    ['hod', 'Dr. Ravi (HOD)', 'hod', null, 'hod123'],
    ['inc', 'Ms. Priya (2nd In-charge)', 'inc', null, 'inc123'],
    ['s1', 'Mr. Kumar', 'staff', null, 'staff123'],
    ['s2', 'Ms. Lakshmi', 'staff', null, 'staff123'],
    ['s3', 'Mr. Arun', 'staff', null, 'staff123'],
    ['s4', 'Ms. Divya', 'staff', null, 'staff123'],
    ['st1', 'Student (II CSE-A)', 'student', 1, 'stu123'],
    ['st2', 'Student (II CSE-B)', 'student', 2, 'stu123']];
  for (const u of users)
    await c.query('INSERT INTO users(id,name,role,class_id,pw_hash) VALUES (?,?,?,?,?)',
      [u[0], u[1], u[2], u[3], await bcrypt.hash(u[4], 10)]);

  // subject allocation: same 5 subjects for both classes (ids 1-5 = class A, 6-10 = class B)
  const N = [['Maths', 's1', 'theory'], ['Data Structures', 's2', 'theory'], ['Operating Systems', 's3', 'theory'], ['DBMS', 's4', 'theory'], ['DS Lab', 's1', 'lab']];
  for (let ci = 1; ci <= 2; ci++)
    for (const n of N) {
      const [r] = await c.query('INSERT INTO subjects(name,class_id,kind,hours) VALUES (?,?,?,?)', [n[0], ci, n[2], n[2] === 'lab' ? 2 : 4]);
      const shared = ci === 1 && n[0] === 'DBMS';                       // sharing example: DBMS of class A
      await c.query('INSERT INTO subject_staff VALUES (?,?,?)', [r.insertId, n[1], shared ? '1,2' : '']);
      if (shared) await c.query('INSERT INTO subject_staff VALUES (?,?,?)', [r.insertId, 's2', '3,4,5']);
    }

  // a project: not in the timetable, counted as extra hours, allotted by the HOD
  const [pr] = await c.query("INSERT INTO subjects(name,class_id,kind,hours) VALUES ('Project',1,'project',2)");
  await c.query("INSERT INTO subject_staff VALUES (?,?,'')", [pr.insertId, 's3']);
  await c.query("INSERT INTO student_profiles (student_id,reg_no,dob,gender,mobile,father_name,parent_mobile,address) VALUES ('st1','REG001','2006-05-14','Male','9876543210','Sample Father','9876500000','12, Sample Street, Mannargudi')");

  // 6 days x 5 periods per class, rotated so no staff is double-booked
  for (let ci = 1; ci <= 2; ci++)
    for (let d = 0; d < 6; d++)
      for (let p = 0; p < 5; p++) {
        const idx = (d + p + (ci - 1) * 2) % 5;
        let staff = N[idx][1];
        if (ci === 1 && idx === 3) staff = d % 2 === 0 ? 's4' : 's2';   // shared DBMS: one of the two goes, the other is free
        await c.query('INSERT INTO timetable (class_id,day,period,subject_id,staff_id) VALUES (?,?,?,?,?)',
          [ci, d + 1, p + 1, (ci - 1) * 5 + idx + 1, staff]);
      }

  console.log('Sample data ready.\nClass in-charge: II CSE-A = s2, II CSE-B = s3. DBMS of II CSE-A is shared by s4 (Units 1,2) and s2 (Units 3,4,5).\nLogins: hod/hod123, inc/inc123, s1..s4/staff123, st1,st2/stu123');
  await c.end();
})().catch(e => { console.error('SEED FAILED:', e.message); process.exit(1); });
