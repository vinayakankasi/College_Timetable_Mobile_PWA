# College Timetable – Mobile PWA deployment

This build adds PWA install support and deployment configuration to the existing Node/Express + MySQL application. It is **PWA-ready**, not yet publicly hosted: public deployment requires your own GitHub/hosting account and a reachable MySQL database.

## A. Run and test on your computer

1. Install Node.js LTS and MySQL.
2. Create/import the database `college_tt` using `schema.sql` (only for a fresh database).
3. Configure `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME` in your environment or update them in your local environment.
4. In this project folder run:
   ```bash
   npm install
   npm start
   ```
5. Open `http://localhost:3000` and test HOD, staff and student accounts. Do not run `node seed.js` on a real database: the seed script DROPS the `college_tt` database and inserts demo accounts.

## B. Deploy online (Render + hosted MySQL)

1. Create a private GitHub repository and upload this project (do not upload real passwords or production data).
2. Create a MySQL database with a provider that permits external connections. Note its host, port, database name, username and password. Import `schema.sql` into a **new/empty** database. If migrating an existing college database, take a backup and use a safe migration instead of overwriting it.
3. In Render, choose **New > Web Service**, connect your GitHub repository, set:
   - Runtime: Node
   - Build command: `npm install`
   - Start command: `npm start`
4. Add these environment variables in Render (use values from your database provider):
   - `DB_HOST`
   - `DB_PORT` (usually `3306`)
   - `DB_USER`
   - `DB_PASS`
   - `DB_NAME` (usually `college_tt`)
5. Deploy. Open the assigned HTTPS `onrender.com` URL. Test `/health` (should return JSON with `ok: true`), then test every role and internal marks.
6. Render free web services may sleep when idle. For a college-wide production system, choose an appropriate always-on plan and a managed database with backups.

Render's Node web service deployment guide: https://render.com/docs/deploy-node-express-app

## C. Install on Android

1. Deploy the site first and open its **HTTPS** URL on Android Chrome.
2. Sign in or visit the login screen.
3. Chrome menu `⋮` > **Install app** (or **Add to Home screen**) > Install.
4. Launch **College TT** from the home screen. HOD, Staff and Student use the same app and choose the correct login role.

On iPhone/iPad: open the HTTPS URL in Safari > Share > Add to Home Screen.

PWA install requires HTTPS (localhost is allowed for development) and a web app manifest. This project includes `manifest.webmanifest`, 192/512 icons and a service worker. The service worker caches only the app shell; login, timetable and internal marks require internet access and API responses are deliberately not cached.

PWA install reference: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable

## D. Before real users use it

- Replace all demo/default passwords; enforce strong unique passwords.
- Do not use `seed.js` on a live database (it drops the database).
- Use HTTPS and restrict database network access to the app host where possible.
- Back up MySQL daily and test restoring.
- Use a real college domain if available; set it to the hosting provider.
- Test HOD approval, staff mark entry, student published marks, profile, and logout on multiple phones.
- Keep a copy of the original ZIP and database backup before updating.
