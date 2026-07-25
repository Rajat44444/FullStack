const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'data', 'auth.db');

const TEST_EMAIL = 'user@local';
const TEST_PASSWORD = 'User@123';
const TEST_NAME = 'Demo User';

function run() {
  const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Unable to open DB', err);
      process.exit(1);
    }
  });

  bcrypt.hash(TEST_PASSWORD, 10, (err, hash) => {
    if (err) { console.error(err); process.exit(1); }
    db.run('INSERT OR IGNORE INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)', [TEST_NAME, TEST_EMAIL, hash, 'user', 'active'], function (e) {
      if (e) { console.error('Insert failed', e); process.exit(1); }
      console.log('Test user ensured (id may be existing):', TEST_EMAIL, TEST_PASSWORD);
      db.get('SELECT id, name, email, role, status FROM users WHERE email = ?', [TEST_EMAIL], (er, row) => {
        if (er) { console.error(er); process.exit(1); }
        console.log('User row:', row);
        db.close();
      });
    });
  });
}

run();
