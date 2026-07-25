const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, '..', 'data', 'auth.db');

function run() {
  const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Unable to open DB', err);
      process.exit(1);
    }
  });

  db.serialize(() => {
    db.all("PRAGMA table_info('tasks')", (err, cols) => {
      if (err) return console.error('PRAGMA error', err);
      const names = (cols || []).map(c => c.name);
      const assignedCol = names.includes('assigned_to') ? 'assigned_to' : (names.includes('assignedTo') ? 'assignedTo' : null);
      const assignedNameCol = names.includes('assigned_to_name') ? 'assigned_to_name' : (names.includes('assignedToName') ? 'assignedToName' : null);

      if (!assignedCol) return console.log('No assigned column found on tasks table. Nothing to do.');
      if (!assignedNameCol) {
        console.log('Assignee name column missing, adding assigned_to_name column');
        db.run('ALTER TABLE tasks ADD COLUMN assigned_to_name TEXT', (ae) => {
          if (ae) console.error('Failed to add column', ae);
          doBackfill();
        });
      } else doBackfill();

      function doBackfill() {
        const sql = `UPDATE tasks SET assigned_to_name = (SELECT name FROM users WHERE users.id = tasks.${assignedCol}) WHERE ${assignedCol} IS NOT NULL AND (assigned_to_name IS NULL OR assigned_to_name = '')`;
        db.run(sql, function (err2) {
          if (err2) return console.error('Backfill failed', err2);
          console.log('Backfilled rows:', this.changes);
          db.all(`SELECT id, ${assignedCol} as assignedTo, assigned_to_name FROM tasks ORDER BY id DESC LIMIT 10`, (err3, rows) => {
            if (err3) return console.error(err3);
            console.log('Sample rows after backfill:', rows);
            db.close();
          });
        });
      }
    });
  });
}

run();
