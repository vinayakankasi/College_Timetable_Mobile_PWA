// Entry point. Configure DB_* environment variables for hosted deployment.
const express = require('express'), cors = require('cors');
const { init } = require('./lib/init');
const app = express();
app.use(cors(), express.json({ limit: '10mb' }), express.static(__dirname + '/public'));
app.get('/health', (req, res) => res.json({ ok: true, app: 'College Timetable' }));
app.use(require('./routes/common'), require('./routes/student'), require('./routes/staff'), require('./routes/internal'), require('./routes/admin'));
app.use((err, req, res, next) =>
  res.status(500).json({ error: err.code === 'ER_DUP_ENTRY' ? 'Already exists' : err.message }));
init().catch(e => console.error('Init failed:', e.message));
const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log('College Timetable API on :' + port));
