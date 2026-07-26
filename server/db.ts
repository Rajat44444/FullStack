import fs from 'fs';
import path from 'path';

const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');

const defaultDbPathValue = path.join(__dirname, 'data', 'auth.db');

function ensureDir(filePath: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
}

export function initDatabase(dbPath: string = defaultDbPathValue): Promise<any> {
  ensureDir(dbPath);
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath, (err: Error | null) => {
      if (err) return reject(err);

      // Wrap db.run in a promise; ignoreErr swallows errors (used for idempotent ALTER TABLE)
      const run = (sql: string, ignoreErr = false): Promise<void> =>
        new Promise((res, rej) =>
          db.run(sql, (e: Error | null) => (e && !ignoreErr ? rej(e) : res()))
        );

      (async () => {
        try {
          await run(`
            CREATE TABLE IF NOT EXISTS users (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              name TEXT NOT NULL,
              email TEXT UNIQUE NOT NULL,
              password TEXT NOT NULL,
              role TEXT NOT NULL DEFAULT 'user',
              status TEXT NOT NULL DEFAULT 'pending'
            )
          `);
          // Idempotent migration: add status column to older schemas
          await run("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'", true);

          await run(`
            CREATE TABLE IF NOT EXISTS employee_profiles (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              user_id INTEGER NOT NULL UNIQUE,
              employee_code TEXT NOT NULL UNIQUE,
              department TEXT NOT NULL,
              designation TEXT NOT NULL,
              phone TEXT,
              manager_id INTEGER,
              employment_status TEXT NOT NULL DEFAULT 'active',
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (user_id) REFERENCES users(id),
              FOREIGN KEY (manager_id) REFERENCES users(id)
            )
          `);
          await run('CREATE INDEX IF NOT EXISTS idx_employee_profiles_manager ON employee_profiles(manager_id)');
          await run('CREATE INDEX IF NOT EXISTS idx_employee_profiles_status ON employee_profiles(employment_status)');

          await run(`
            CREATE TABLE IF NOT EXISTS tasks (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              title TEXT NOT NULL,
              description TEXT NOT NULL DEFAULT '',
              status TEXT NOT NULL DEFAULT 'open',
              priority TEXT NOT NULL DEFAULT 'medium',
              due_date TEXT NOT NULL DEFAULT '',
              assigned_to INTEGER,
              assigned_to_name TEXT,
              created_by INTEGER NOT NULL,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (assigned_to) REFERENCES users(id),
              FOREIGN KEY (created_by) REFERENCES users(id)
            )
          `);
          await run('CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks(assigned_to)');
          await run('CREATE INDEX IF NOT EXISTS idx_tasks_created_by ON tasks(created_by)');
          // Migrate legacy 'new' status to 'open'
          await run("UPDATE tasks SET status = 'open' WHERE status = 'new'", true);
          // Drop redundant camelCase duplicate columns (added by old migration, always null)
          await run('ALTER TABLE tasks DROP COLUMN dueDate', true);
          await run('ALTER TABLE tasks DROP COLUMN assignedTo', true);
          await run('ALTER TABLE tasks DROP COLUMN createdBy', true);
          await run('ALTER TABLE tasks DROP COLUMN createdAt', true);

          await run(`
            CREATE TABLE IF NOT EXISTS audit_logs (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              entityType TEXT NOT NULL,
              entityId INTEGER,
              action TEXT NOT NULL,
              userId INTEGER,
              field TEXT,
              oldValue TEXT,
              newValue TEXT,
              createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
          `);
          await run('CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entityType, entityId)');
          // Idempotent migration: add field column to older schemas
          await run("ALTER TABLE audit_logs ADD COLUMN field TEXT", true);

          await run(`
            CREATE TABLE IF NOT EXISTS task_comments (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              taskId INTEGER NOT NULL,
              userId INTEGER NOT NULL,
              comment TEXT NOT NULL,
              createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (taskId) REFERENCES tasks(id),
              FOREIGN KEY (userId) REFERENCES users(id)
            )
          `);
          await run('CREATE INDEX IF NOT EXISTS idx_task_comments_task ON task_comments(taskId)');

          resolve(db);
        } catch (e) {
          reject(e);
        }
      })();
    });
  });
}

export function createUser({ name, email, password, role = 'user', status = 'pending', db }: any): Promise<any> {
  return new Promise((resolve, reject) => {
    bcrypt.hash(password, 10, (err: Error | null, hash: string) => {
      if (err) return reject(err);
      const stmt = db.prepare('INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)');
      stmt.run(name, email.toLowerCase(), hash, role, status, function (this: any, insertErr: Error | null) {
        stmt.finalize();
        if (insertErr) return reject(insertErr);
        resolve({ id: this.lastID, name, email: email.toLowerCase(), role, status });
      });
    });
  });
}

export function findUserByEmail({ email, db }: any): Promise<any | null> {
  return new Promise((resolve, reject) => {
    db.get('SELECT id, name, email, role, status FROM users WHERE email = ?', [email.toLowerCase()], (err: Error | null, row: any) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

export function authenticateUser({ email, password, db }: any): Promise<any> {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM users WHERE email = ?', [email.toLowerCase()], (err: Error | null, row: any) => {
      if (err) return reject(err);
      if (!row) return resolve(null);
      bcrypt.compare(password, row.password, (compareErr: Error | null, matched: boolean) => {
        if (compareErr) return reject(compareErr);
        if (!matched) return resolve(null);
        resolve({ user: { id: row.id, name: row.name, email: row.email, role: row.role, status: row.status } });
      });
    });
  });
}

export function listUsers(db: any): Promise<any[]> {
  return new Promise((resolve, reject) => {
    db.all('SELECT id, name, email, role, status FROM users ORDER BY id', (err: Error | null, rows: any[]) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

const employeeSelect = `
  SELECT ep.id, ep.user_id AS userId, u.name, u.email, u.role, ep.employee_code AS employeeCode,
         ep.department, ep.designation, ep.phone, ep.manager_id AS managerId,
         manager.name AS managerName, ep.employment_status AS employmentStatus,
         ep.created_at AS createdAt, ep.updated_at AS updatedAt
  FROM employee_profiles ep
  JOIN users u ON u.id = ep.user_id
  LEFT JOIN users manager ON manager.id = ep.manager_id
`;

export function createEmployeeProfile({ userId, employeeCode, department, designation, phone, managerId, db }: any): Promise<any> {
  return new Promise((resolve, reject) => {
    const statement = db.prepare(`
      INSERT INTO employee_profiles (user_id, employee_code, department, designation, phone, manager_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    statement.run(userId, employeeCode, department, designation, phone || null, managerId || null, function (this: any, err: Error | null) {
      statement.finalize();
      if (err) return reject(err);
      findEmployeeProfileById({ id: this.lastID, db }).then(resolve, reject);
    });
  });
}

export function findEmployeeProfileById({ id, db }: any): Promise<any | null> {
  return new Promise((resolve, reject) => {
    db.get(`${employeeSelect} WHERE ep.id = ?`, [id], (err: Error | null, row: any) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

export function listEmployeeProfiles({ db, userId, managerId }: any): Promise<any[]> {
  return new Promise((resolve, reject) => {
    let where = '';
    let parameters: any[] = [];
    if (userId) { where = ' WHERE ep.user_id = ?'; parameters = [userId]; }
    if (managerId) { where = ' WHERE ep.manager_id = ? OR ep.user_id = ?'; parameters = [managerId, managerId]; }
    db.all(`${employeeSelect}${where} ORDER BY u.name ASC`, parameters, (err: Error | null, rows: any[]) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

export function updateEmployeeProfile({ id, employeeCode, department, designation, phone, managerId, employmentStatus, db }: any): Promise<any> {
  return new Promise((resolve, reject) => {
    db.run(`
      UPDATE employee_profiles
      SET employee_code = ?, department = ?, designation = ?, phone = ?, manager_id = ?, employment_status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [employeeCode, department, designation, phone || null, managerId || null, employmentStatus, id], function (this: any, err: Error | null) {
      if (err) return reject(err);
      if (!this.changes) return resolve(null);
      findEmployeeProfileById({ id, db }).then(resolve, reject);
    });
  });
}

export function deactivateEmployeeProfile({ id, db }: any): Promise<boolean> {
  return new Promise((resolve, reject) => {
    db.run(`UPDATE employee_profiles SET employment_status = 'inactive', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [id], function (this: any, err: Error | null) {
      if (err) return reject(err);
      resolve(this.changes > 0);
    });
  });
}

export function findUserById({ id, db }: any): Promise<any | null> {
  return new Promise((resolve, reject) => {
    db.get('SELECT id, name, email, role FROM users WHERE id = ?', [id], (err: Error | null, row: any) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

export function listManagers(db: any): Promise<any[]> {
  return new Promise((resolve, reject) => {
    db.all(`SELECT id, name, email, role FROM users WHERE role IN ('manager', 'admin') ORDER BY name ASC`, (err: Error | null, rows: any[]) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

export function searchUsers({ db, search, roles, userId }: any): Promise<any[]> {
  return new Promise((resolve, reject) => {
    const filters: string[] = [];
    const parameters: any[] = [];
    if (roles?.length) {
      filters.push(`role IN (${roles.map(() => '?').join(', ')})`);
      parameters.push(...roles);
    }
    if (userId) {
      filters.push('id = ?');
      parameters.push(userId);
    }
    const normalizedSearch = String(search || '').trim();
    if (normalizedSearch) {
      filters.push('(name LIKE ? COLLATE NOCASE OR email LIKE ? COLLATE NOCASE)');
      const pattern = `%${normalizedSearch}%`;
      parameters.push(pattern, pattern);
    }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    db.all(`SELECT id, name, email, role FROM users ${where} ORDER BY name ASC LIMIT 20`, parameters, (err: Error | null, rows: any[]) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

export function findTaskById({ id, db }: any): Promise<any | null> {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM tasks WHERE id = ?', [id], (err: Error | null, row: any) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

export function createAuditLog({ entityType, entityId, action, userId, field, oldValue, newValue, db }: any): Promise<any> {
  return new Promise((resolve, reject) => {
    db.run(
      'INSERT INTO audit_logs (entityType, entityId, action, userId, field, oldValue, newValue) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [entityType, entityId ?? null, action, userId ?? null, field ?? null, oldValue ?? null, newValue ?? null],
      function (this: any, err: Error | null) {
        if (err) return reject(err);
        resolve({ id: this.lastID });
      }
    );
  });
}

export function listAuditLogs({ db, entityType, entityId, page = 1, pageSize = 25, sortBy = 'id', sortDir = 'DESC' }: any): Promise<{ rows: any[]; total: number }> {
  const allowedCols = new Set(['id', 'createdAt', 'entityId', 'action', 'userId', 'field']);
  const col = allowedCols.has(sortBy) ? sortBy : 'id';
  const dir = sortDir === 'ASC' ? 'ASC' : 'DESC';
  return new Promise((resolve, reject) => {
    const filters: string[] = [];
    const params: any[] = [];
    if (entityType) { filters.push('entityType = ?'); params.push(entityType); }
    if (entityId !== undefined && entityId !== null) { filters.push('entityId = ?'); params.push(entityId); }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    db.get(`SELECT COUNT(1) as total FROM audit_logs ${where}`, params, (err: Error | null, row: any) => {
      if (err) return reject(err);
      const total = row?.total || 0;
      const offset = (Math.max(1, Number(page)) - 1) * Number(pageSize);
      db.all(
        `SELECT * FROM audit_logs ${where} ORDER BY ${col} ${dir} LIMIT ? OFFSET ?`,
        [...params, Number(pageSize), offset],
        (err2: Error | null, rows: any[]) => {
          if (err2) return reject(err2);
          resolve({ rows: rows || [], total });
        }
      );
    });
  });
}

export const defaultDbPath = defaultDbPathValue;
