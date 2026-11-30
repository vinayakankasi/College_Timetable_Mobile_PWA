# College Timetable / Internal Marks - Fixed Version

## Fixes included
1. Registered `routes/internal.js` in `server.js`. This restores the Internal Marks APIs used by HOD, Staff and Student screens, which previously returned 404 because the router was not mounted.
2. Added a role-specific dashboard overview for Student and Staff.
3. Added an HOD Control Centre dashboard with department totals, internal-mark status counts, timetable totals and quick navigation to Internal Marks, Manage Department, Subject Allocation, Timetable, Daily Changes and Profile.
4. Added dashboard quick-scroll actions and responsive dashboard styling.

## Run
1. Install Node.js and MySQL.
2. Create/import the project's `college_tt` database using the supplied SQL schema.
3. In this folder, run `npm install`.
4. Start using `start.bat` (Windows) or set `DB_PASS` and run `node seed.js` then `node server.js`.
5. Open `http://localhost:3000`.

The ZIP excludes `node_modules` to keep it small; `npm install` restores dependencies from `package-lock.json`.

## Important
Keep your existing database and take a backup before applying schema changes. This repair changes route registration and the web UI; it does not intentionally change marks or database records.
