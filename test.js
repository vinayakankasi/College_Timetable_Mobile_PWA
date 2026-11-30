// Run while the server is running:  node test.js
const B = 'http://localhost:3000';
let pass = 0, fail = 0;
async function call(m, p, body, tok) {
  const r = await fetch(B + p, { method: m, headers: { 'Content-Type': 'application/json',
    ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j };
}
function check(name, ok, extra = '') { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  -> ' + extra : '')); }
function nextMonday() { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

(async () => {
  const date = nextMonday();
  console.log('Test date (a Monday):', date, '\n');
  const hod = (await call('POST', '/login', { id: 'hod', password: 'hod123' })).j.token;
  const s2 = (await call('POST', '/login', { id: 's2', password: 'staff123' })).j.token;
  const st1 = (await call('POST', '/login', { id: 'st1', password: 'stu123' })).j.token;
  check('HOD login gives token', !!hod);
  check('Wrong password rejected', (await call('POST', '/login', { id: 'hod', password: 'x' })).s === 401);
  check('Student cannot open admin data', (await call('GET', '/meta', null, st1)).s === 403);
  check('Staff cannot see another staff timetable', (await call('GET', '/timetable/staff/s3', null, s2)).s === 403);
  const ctt = (await call('GET', '/timetable/class/1', null, st1)).j;
  check('Student sees own class timetable (30 periods)', ctt.base.length === 30);
  const dbmsCells = ctt.base.filter(r => r.subject === 'DBMS');
  check('Shared paper: each period shows ONE staff with units',
    dbmsCells.length === 6 && dbmsCells.every(r => /^(Ms\. Divya \(Units 1,2\)|Ms\. Lakshmi \(Units 3,4,5\))$/.test(r.staff)),
    [...new Set(dbmsCells.map(r => r.staff))].join(' | '));

  // Day order: Sun-Thu working, Fri/Sat off, 6th day order carries into next week
  const cal = (await call('GET', '/dayorders?from=' + date + '&days=14', null, hod)).j;
  const work = cal.filter(x => x.order > 0);
  let seq = work.length > 5;
  for (let i = 1; i < work.length; i++) if (work[i].order !== (work[i - 1].order % 6) + 1) seq = false;
  check('Fri & Sat are off', cal.filter(x => x.dow === 5 || x.dow === 6).every(x => x.order === 0));
  check('Day order continues across the weekend (6th day -> next week)', seq, work.map(x => x.order).join(','));

  const meta = (await call('GET', '/meta', null, hod)).j;
  check('Sample data loaded', meta.classes.length === 2 && meta.subjects.length === 11 && meta.tt.length === 60,
    meta.classes.length + ' classes, ' + meta.subjects.length + ' subjects');
  check('Staff double-booking blocked', (await call('PUT', '/timetable',
    { class_id: 2, day: 1, period: 1, subject_id: 6 }, hod)).s === 409);

  // MAIN RULE: only one sharing staff goes to the class in a period; the others are free for other classes
  check('Staff who teaches DBMS (s4) is busy in that period', (await call('PUT', '/timetable', { class_id: 2, day: 1, period: 4, subject_id: 9 }, hod)).s === 409);
  check('Free co-sharer (s2) can be placed in another class in the same period', (await call('PUT', '/timetable', { class_id: 2, day: 1, period: 4, subject_id: 7 }, hod)).s === 200);
  check('In-charge cannot switch the DBMS period to s2 while s2 is busy elsewhere', (await call('PUT', '/timetable/slot', { class_id: 1, day: 1, period: 4, staff_id: 's2' }, s2)).s === 409);
  await call('PUT', '/timetable', { class_id: 2, day: 1, period: 4, subject_id: 6 }, hod);          // restore
  check('After that, in-charge can switch the period to s2', (await call('PUT', '/timetable/slot', { class_id: 1, day: 1, period: 4, staff_id: 's2' }, s2)).s === 200);
  await call('PUT', '/timetable/slot', { class_id: 1, day: 1, period: 4, staff_id: 's4' }, s2);      // restore

  // Mr. Kumar (s1) on leave, automatic cover
  const auto = (await call('POST', '/substitutions/auto', { date, staff_id: 's1' }, hod)).j;
  check('Auto-assign covered s1 periods', auto.assigned.length > 0, auto.assigned.length + ' assigned, ' + auto.unfilled.length + ' unfilled');
  let allowed = true;
  for (const a of auto.assigned) {
    const ok = meta.share.some(x => x.staff_id === a.sub_staff && meta.subjects.find(s => s.id === x.subject_id).class_id === a.class_id);
    console.log('        class ' + a.class_id + ' period ' + a.period + ' -> covered by ' + a.sub_staff + (ok ? '' : '  (NOT allotted to this class!)'));
    if (!ok || a.sub_staff === 's1') allowed = false;
  }
  check('Cover only by staff allotted to that class', allowed);

  const bad = auto.assigned[0];
  const r = await call('POST', '/substitutions', { date, class_id: bad.class_id, period: bad.period, orig_staff: 's1', sub_staff: 's1' }, hod);
  check('Absent staff cannot be own substitute', r.s === 409);

  const w1 = (await call('GET', '/workload/s1?date=' + date, null, hod)).j;
  check('Workload: theory 8 h + practical 6 h = 14, leave cuts 3 h', w1.theory_hours === 8 && w1.practical_hours === 6 && w1.allotment === 14 && w1.leave_cut === 3 && w1.net === 11, JSON.stringify(w1));
  const w2 = (await call('GET', '/workload/' + bad.sub_staff + '?date=' + date, null, hod)).j;
  check('Substitute gets cover hours', w2.cover >= 1, JSON.stringify(w2));

  // Sharing: s2 is class in-charge of class 1 (II CSE-A), s3 of class 2
  const s3 = (await call('POST', '/login', { id: 's3', password: 'staff123' })).j.token;
  const s4 = (await call('POST', '/login', { id: 's4', password: 'staff123' })).j.token;
  await call('POST', '/subjects', { name: 'Test Paper', staff_id: '', class_id: 1 }, hod);
  const tp = (await call('GET', '/meta', null, hod)).j.subjects.find(s => s.name === 'Test Paper');
  check('Open paper has no staff yet', !!tp);
  await call('POST', '/choices', { subject_id: tp.id }, s3);
  await call('POST', '/choices', { subject_id: tp.id }, s4);
  check('Student cannot choose papers', (await call('POST', '/choices', { subject_id: tp.id }, st1)).s === 403);
  check('Class in-charge sees own class papers', (await call('GET', '/classes/1/papers', null, s2)).s === 200);
  check('Class in-charge cannot open another class', (await call('GET', '/classes/2/papers', null, s2)).s === 403);
  check('Staff who is not in-charge cannot share', (await call('POST', '/subjects/' + tp.id + '/staff', { staff_id: 's3', units: '1' }, s3)).s === 403);
  check('In-charge shares with all willing staff', (await call('POST', '/subjects/' + tp.id + '/share-willing', null, s2)).s === 200);
  check('In-charge gives units to a 3rd staff (themselves)', (await call('POST', '/subjects/' + tp.id + '/staff', { staff_id: 's2', units: '5' }, s2)).s === 200);
  check('4th staff refused (max 3 share a paper)', (await call('POST', '/subjects/' + tp.id + '/staff', { staff_id: 's1', units: '' }, s2)).s === 409);
  const pp = (await call('GET', '/classes/1/papers', null, s2)).j.papers.find(p => p.id === tp.id);
  check('Paper now shared by 3 staff', pp.sharers.length === 3, pp.sharers.map(x => x.id).join(','));
  await call('POST', '/subjects/' + tp.id + '/staff', { staff_id: 's3', units: '1,2', hours: 3 }, s2);
  const w3 = (await call('GET', '/workload/s3', null, hod)).j;
  check('Hours given to a staff are used as set (not split equally): 4 + 4 + 3 = 11', w3.theory_hours === 11, JSON.stringify(w3));
  await call('DELETE', '/subjects/' + tp.id, null, hod);

  // Modify / remove: classes, students, staff, papers
  await call('POST', '/classes', { name: 'Temp Class' }, hod);
  const tc = (await call('GET', '/meta', null, hod)).j.classes.find(c => c.name === 'Temp Class');
  check('Class renamed', (await call('PUT', '/classes/' + tc.id, { name: 'Temp Class 2' }, hod)).s === 200);
  await call('POST', '/students', { id: 'tmpst', name: 'Temp Student', class_id: tc.id }, hod);
  check('Class with students cannot be removed', (await call('DELETE', '/classes/' + tc.id, null, hod)).s === 409);
  check('Student modified (name, class, password)', (await call('PUT', '/students/tmpst', { name: 'Temp Student 2', class_id: tc.id, password: 'newpass1' }, hod)).s === 200);
  check('Student logs in with the new password', !!(await call('POST', '/login', { id: 'tmpst', password: 'newpass1' })).j.token);
  check('Student removed', (await call('DELETE', '/students/tmpst', null, hod)).s === 200);
  check('Empty class removed', (await call('DELETE', '/classes/' + tc.id, null, hod)).s === 200);
  await call('POST', '/staff', { id: 'tmpf', name: 'Temp Staff', password: 'tmp12345' }, hod);
  const tf = (await call('POST', '/login', { id: 'tmpf', password: 'tmp12345' })).j.token;
  check('Staff modified', (await call('PUT', '/staff/tmpf', { name: 'Temp Staff 2' }, hod)).s === 200);
  check('Staff cannot modify staff', (await call('PUT', '/staff/s1', { name: 'x' }, s2)).s === 403);
  check('HOD cannot remove self', (await call('DELETE', '/staff/hod', null, hod)).s === 400);
  check('Role changed to 2nd In-charge', (await call('PUT', '/staff/tmpf', { role: 'inc' }, hod)).s === 200);
  check('New 2nd In-charge gets admin access at once', (await call('GET', '/meta', null, tf)).s === 200);
  check('Role changed back to staff', (await call('PUT', '/staff/tmpf', { role: 'staff' }, hod)).s === 200);
  check('Admin access removed at once', (await call('GET', '/meta', null, tf)).s === 403);
  check('HOD cannot change own role', (await call('PUT', '/staff/hod', { role: 'staff' }, hod)).s === 400);
  check('Staff cannot change roles', (await call('PUT', '/staff/tmpf', { role: 'hod' }, s2)).s === 403);
  check('Staff removed', (await call('DELETE', '/staff/tmpf', {}, hod)).s === 200);
  check('Removed staff token stops working', (await call('GET', '/choices', null, tf)).s === 401);
  await call('POST', '/subjects', { name: 'Temp Paper 2', staff_id: '', class_id: 1 }, hod);
  const tp2 = (await call('GET', '/meta', null, hod)).j.subjects.find(s => s.name === 'Temp Paper 2');
  check('Paper renamed / moved to another class', (await call('PUT', '/subjects/' + tp2.id, { name: 'Temp Paper 3', class_id: 2 }, hod)).s === 200);
  check('Paper removed', (await call('DELETE', '/subjects/' + tp2.id, null, hod)).s === 200);

  // Paper rules: each staff selects 3-4 THEORY papers of any class; labs and projects are not counted
  const c0 = (await call('GET', '/choices', null, s4)).j;
  check('Staff sees theory papers of all classes (no labs / projects)', c0.papers.length === 8 && c0.papers.every(p => !/Lab|Project/.test(p.name)), c0.papers.length + ' papers');
  check('Rule shown: minimum 3, maximum 4', c0.min === 3 && c0.max === 4 && c0.selected === 2, 'selected ' + c0.selected);
  const freeP = c0.papers.filter(p => !p.mine && !p.willing);
  check('3rd paper accepted', (await call('POST', '/choices', { subject_id: freeP[0].id }, s4)).s === 200);
  check('4th paper accepted', (await call('POST', '/choices', { subject_id: freeP[1].id }, s4)).s === 200);
  check('5th paper refused (maximum 4)', (await call('POST', '/choices', { subject_id: freeP[2].id }, s4)).s === 409);
  const lab = meta.subjects.find(s => s.kind === 'lab'), proj = meta.subjects.find(s => s.kind === 'project');
  check('Lab cannot be chosen by staff', (await call('POST', '/choices', { subject_id: lab.id }, s2)).s === 409);
  check('Class in-charge cannot allot a project (HOD only)', (await call('POST', '/subjects/' + proj.id + '/staff', { staff_id: 's2' }, s2)).s === 403);
  check('Project is not placed in the timetable', (await call('PUT', '/timetable', { class_id: 1, day: 1, period: 1, subject_id: proj.id }, hod)).s === 400);
  const wp = (await call('GET', '/workload/s3', null, hod)).j;
  check('Project hours are extra (not in the 12 theory hours)', wp.project_hours === 2 && wp.theory_hours === 8, JSON.stringify(wp));
  for (const p of [freeP[0], freeP[1]]) await call('DELETE', '/choices', { subject_id: p.id }, s4);
  const sm = (await call('GET', '/staff-summary', null, hod)).j;
  check('HOD sees every staff with papers and hours', sm.length >= 5 && sm.find(x => x.id === 's1').lab === 6);

  // Student data form
  const pf = { reg_no: 'REG001', mobile: '9999999999', father_name: 'Test Father', address: 'Test Street' };
  check('Student saves own form', (await call('PUT', '/profile/st1', pf, st1)).s === 200);
  check('Student reads own form', (await call('GET', '/profile/st1', null, st1)).j.mobile === '9999999999');
  const st2 = (await call('POST', '/login', { id: 'st2', password: 'stu123' })).j.token;
  check('Another student cannot read it', (await call('GET', '/profile/st1', null, st2)).s === 403);
  check('Other class in-charge cannot read it', (await call('GET', '/profile/st1', null, s3)).s === 403);
  check('Own class in-charge can read it', (await call('GET', '/profile/st1', null, s2)).s === 200);
  const cd = (await call('GET', '/classes/1/students-data', null, s2)).j;
  check('Class list data for PDF', Array.isArray(cd) && cd.some(x => x.id === 'st1' && x.mobile === '9999999999'));
  check('Student cannot get class list', (await call('GET', '/classes/1/students-data', null, st1)).s === 403);

  // Roll number + photo, roll number order
  check('Student saves Tamil name', (await call('PUT', '/profile/st1', { ...pf, name_ta: 'அருண் குமார்' }, st1)).s === 200);
  check('Profile API gives English and Tamil name', (await call('GET', '/profile/st1', null, st1)).j.name_ta === 'அருண் குமார்');
  check('Class students API gives Tamil name', (await call('GET', '/classes/1/students-data', null, s2)).j.find(x => x.id === 'st1').name_ta === 'அருண் குமார்');
  await call('POST', '/students', { id: 'tmpT', name: 'Temp T', name_ta: 'தற்காலிக', class_id: 1 }, hod);
  check('HOD adds student with Tamil name', (await call('GET', '/meta', null, hod)).j.students.find(x => x.id === 'tmpT').name_ta === 'தற்காலிக');
  check('HOD modifies Tamil name', (await call('PUT', '/students/tmpT', { name: 'Temp T', class_id: 1, name_ta: 'மாற்றம்' }, hod)).s === 200);
  await call('DELETE', '/students/tmpT', null, hod);
  const jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
  check('Student cannot set his own roll number', (await call('PUT', '/profile/st1', { ...pf, roll_no: '99' }, st1)).s === 200 && (await call('GET', '/profile/st1', null, st1)).j.roll_no === '1');
  check('Class in-charge sets roll number', (await call('PUT', '/profile/st1', { ...pf, roll_no: '5' }, s2)).s === 200);
  check('Student saves photo', (await call('PUT', '/profile/st1', { ...pf, photo: jpg }, st1)).s === 200);
  const pr1 = (await call('GET', '/profile/st1', null, st1)).j;
  check('Profile API gives photo and roll number', pr1.photo === jpg && pr1.roll_no === '5');
  check('Non-JPEG photo refused', (await call('PUT', '/profile/st1', { ...pf, photo: 'data:text/html;base64,AAAA' }, st1)).s === 400);
  await call('POST', '/students', { id: 'tmpA', name: 'Temp A', class_id: 1 }, hod);
  await call('POST', '/students', { id: 'tmpB', name: 'Temp B', class_id: 1 }, hod);
  check('Roll number 10 set', (await call('PUT', '/profile/tmpA', { roll_no: '10' }, hod)).s === 200);
  check('Roll number 2 set', (await call('PUT', '/profile/tmpB', { roll_no: '2' }, hod)).s === 200);
  check('Duplicate roll number refused', (await call('PUT', '/profile/tmpB', { roll_no: '5' }, hod)).s === 409);
  const cl = (await call('GET', '/classes/1/students-data', null, s2)).j;
  const ord = cl.filter(x => x.roll_no).map(x => x.roll_no).join(',');
  check('Class students API: roll number order (2, 5, 10 - not 10, 2, 5)', ord === '2,5,10', ord);
  check('Class students API gives photo and roll number', cl.find(x => x.id === 'st1').photo === jpg && cl.find(x => x.id === 'st1').roll_no === '5');
  await call('DELETE', '/students/tmpA', null, hod); await call('DELETE', '/students/tmpB', null, hod);

  // Staff profile (each staff updates his own), password, bulk upload
  const sp = { name: 'Ms. Divya', name_ta: 'திருமதி திவ்யா', designation: 'Assistant Professor', qualification: 'M.E., Ph.D.', mobile: '9000000000' };
  check('Staff updates own profile', (await call('PUT', '/staff-profile/s4', sp, s4)).s === 200);
  const gp = (await call('GET', '/staff-profile/s4', null, s4)).j;
  check('Staff reads own profile (English + Tamil name)', gp.designation === 'Assistant Professor' && gp.name_ta === 'திருமதி திவ்யா' && gp.name === 'Ms. Divya');
  check('Other staff cannot read it', (await call('GET', '/staff-profile/s4', null, s3)).s === 403);
  check('Student cannot read staff profile', (await call('GET', '/staff-profile/s4', null, st1)).s === 403);
  check('HOD can read it', (await call('GET', '/staff-profile/s4', null, hod)).s === 200);
  await call('POST', '/staff', { id: 'tmpg', name: 'Temp G', password: 'oldpass1' }, hod);
  const tg = (await call('POST', '/login', { id: 'tmpg', password: 'oldpass1' })).j.token;
  check('Wrong current password refused', (await call('POST', '/me/password', { current: 'bad', password: 'newpass12' }, tg)).s === 400);
  check('Password changed by the user himself', (await call('POST', '/me/password', { current: 'oldpass1', password: 'newpass12' }, tg)).s === 200);
  check('Login works with the new password', !!(await call('POST', '/login', { id: 'tmpg', password: 'newpass12' })).j.token);
  const rowsS = [
    { login_id: 'bk1', name: 'Bulk One', name_ta: 'பல்க் ஒன்று', class: 'II CSE-A', roll_no: '31', mobile: '9111111111', father_name: 'Father One' },
    { login_id: 'bk2', name: 'Bulk Two', class: 'No Such Class' },
    { login_id: 'bk1', mobile: '9222222222' },
    { login_id: 'tmpg', name: 'x', class: 'II CSE-A' },
    { name: 'No id' }];
  check('Only HOD can bulk upload', (await call('POST', '/bulk/students', { rows: rowsS }, s2)).s === 403);
  const bu = (await call('POST', '/bulk/students', { rows: rowsS }, hod)).j;
  check('Bulk students: 1 created, 1 updated, 3 errors', bu.created === 1 && bu.updated === 1 && bu.errors.length === 3, JSON.stringify(bu));
  const bk = (await call('GET', '/profile/bk1', null, hod)).j;
  check('Bulk update keeps old values, changes given ones', bk.mobile === '9222222222' && bk.father_name === 'Father One' && bk.roll_no === '31' && bk.name_ta === 'பல்க் ஒன்று');
  const bs = (await call('POST', '/bulk/staff', { rows: [{ login_id: 'bks1', name: 'Bulk Staff', designation: 'Lecturer' }, { login_id: 'bks1', mobile: '9333333333' }, { login_id: 'bk1', name: 'x' }] }, hod)).j;
  check('Bulk staff: 1 created, 1 updated, 1 error (ID of a student)', bs.created === 1 && bs.updated === 1 && bs.errors.length === 1, JSON.stringify(bs));
  const bsp = (await call('GET', '/staff-profile/bks1', null, hod)).j;
  check('Bulk staff profile merged', bsp.designation === 'Lecturer' && bsp.mobile === '9333333333');
  await call('DELETE', '/students/bk1', null, hod); await call('DELETE', '/staff/bks1', {}, hod); await call('DELETE', '/staff/tmpg', {}, hod);

  // Internal assessment sheet: staff enter -> submit -> HOD approves -> student sees / export
  const s1 = (await call('POST', '/login', { id: 's1', password: 'staff123' })).j.token;
  await call('DELETE', '/internal/sheet/1', null, hod);
  await call('PUT', '/subjects/1', { name: 'Maths', code: 'CS101' }, hod);
  check('Sharing staff opens the sheet', (await call('GET', '/internal/sheet/1', null, s1)).s === 200);
  check('Other staff cannot open it', (await call('GET', '/internal/sheet/1', null, s3)).s === 403);
  check('Student cannot open a sheet', (await call('GET', '/internal/sheet/1', null, st1)).s === 403);
  check('Project has no sheet', (await call('GET', '/internal/sheet/' + proj.id, null, hod)).s === 404);
  check('Mark above the maximum refused', (await call('PUT', '/internal/sheet/1/marks', { rows: [{ student_id: 'st1', t1: 80 }] }, s1)).s === 400);
  check('Incomplete sheet cannot be submitted', (await call('POST', '/internal/sheet/1/submit', null, s1)).s === 409);
  check('Marks saved as draft (AB for absent allowed)', (await call('PUT', '/internal/sheet/1/marks', { rows: [{ student_id: 'st1', t1: '60', t2: 'AB', quiz: '4', assgn: '5' }] }, s1)).s === 200);
  const sh1 = (await call('GET', '/internal/sheet/1', null, s1)).j;
  check('Sheet lists the student with roll number and code', sh1.students.length >= 1 && sh1.students[0].id === 'st1' && sh1.students[0].t2 === -1 && sh1.subject.code === 'CS101' && sh1.settings.college.startsWith('KHADIR'));
  await call('PUT', '/internal/sheet/1/marks', { rows: [{ student_id: 'st1', t1: '60', t2: '45', quiz: '4', assgn: '5' }] }, s1);
  check('Staff cannot approve', (await call('POST', '/internal/sheet/1/approve', null, s1)).s === 403);
  check('Submit for HOD approval', (await call('POST', '/internal/sheet/1/submit', null, s1)).s === 200);
  check('Staff cannot edit after submit', (await call('PUT', '/internal/sheet/1/marks', { rows: [{ student_id: 'st1', t1: '61' }] }, s1)).s === 409);
  check('Student sees nothing before approval', (await call('GET', '/my/internal', null, st1)).j.length === 0);
  check('HOD returns it for correction', (await call('POST', '/internal/sheet/1/return', { remarks: 'Check Test II' }, hod)).s === 200);
  check('Staff sees the HOD remark', (await call('GET', '/internal/sheet/1', null, s1)).j.remarks === 'Check Test II');
  await call('POST', '/internal/sheet/1/submit', null, s1);
  check('HOD approves', (await call('POST', '/internal/sheet/1/approve', null, hod)).s === 200);
  const mi = (await call('GET', '/my/internal', null, st1)).j;
  check('Approved marks reach the student: 12 + 9 -> avg 10.5, + 4 + 5 = 19.5, final 20', mi.length === 1 && mi[0].total === 19.5 && mi[0].final === 20, JSON.stringify(mi));
  const ex = (await call('GET', '/internal/export', null, hod)).j;
  check('HOD export has the approved row', ex.some(r => r.login_id === 'st1' && r.code === 'CS101' && r.final === 20));
  check('Approved sheet is locked', (await call('PUT', '/internal/sheet/1/marks', { rows: [{ student_id: 'st1', t1: '10' }] }, hod)).s === 409);
  check('HOD reopens it', (await call('POST', '/internal/sheet/1/reopen', null, hod)).s === 200);
  check('Only HOD changes the sheet heading', (await call('PUT', '/internal/settings', { month: 'DECEMBER-2026' }, s2)).s === 403);
  await call('DELETE', '/internal/sheet/1', null, hod);

  // cleanup so you can re-run
  for (const a of auto.assigned) await call('DELETE', '/substitutions', { date, class_id: a.class_id, period: a.period }, hod);
  await call('DELETE', '/leaves', { staff_id: 's1', date }, hod);
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Could not reach server - is "node server.js" running?', e.message); process.exit(1); });
