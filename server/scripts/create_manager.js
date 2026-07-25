#!/usr/bin/env node
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');

async function main() {
  const name = process.argv[2] || 'Manager';
  const email = (process.argv[3] || 'manager@local').toLowerCase();
  const password = process.argv[4] || 'Manager@123';
  const dbPath = path.join(__dirname, '..', 'data', 'auth.db');
  try {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
    const db = new sqlite3.Database(dbPath);
    // ensure users table exists (best-effort)
    db.serialize(() => {
      db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        status TEXT NOT NULL DEFAULT 'pending'
      )`);
      bcrypt.hash(password, 10, (err, hash) => {
        if (err) {
          console.error('Hash error', err);
          process.exit(1);
        }
        const stmt = db.prepare('INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)');
        stmt.run(name, email, hash, 'manager', 'active', function (runErr) {
          stmt.finalize();
          if (runErr) {
            if (String(runErr.message).includes('UNIQUE constraint failed')) {
              console.error('A user with that email already exists');
              process.exit(1);
            }
            console.error('DB error', runErr);
            process.exit(1);
          }
          console.log('Manager created: { id:', this.lastID, ', name:', name, ', email:', email, ' }');
          console.log('Password:', password);
          db.close();
        });
      });
    });
  } catch (e) {
    console.error('Failed to create manager:', e && e.message ? e.message : e);
    process.exit(1);
  }
}

main();
