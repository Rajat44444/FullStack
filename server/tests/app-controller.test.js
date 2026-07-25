const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const AppController = require('../controllers/appController').default;
const { initDatabase } = require('../db');

function responseCapture() {
  return {
    statusCode: 200,
    payload: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.payload = body;
      return this;
    },
    send(body) {
      this.payload = body;
      return this;
    },
  };
}

test('single controller handles GET and POST requests', async () => {
  const controller = new AppController();

  let payload;
  let statusCode = 200;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      payload = body;
      return this;
    },
  };

  await controller.handle({ method: 'GET', originalUrl: '/api/http', url: '/api/http' }, res);
  assert.equal(payload.message, 'GET handler from AppController');
  assert.equal(payload.url, '/api/http');

  await controller.handle({ method: 'POST', originalUrl: '/api/http', url: '/api/http', body: { hello: 'world' } }, res);
  assert.equal(statusCode, 201);
  assert.equal(payload.body.hello, 'world');
  assert.equal(payload.url, '/api/http');
});

test('enforces employee CRUD scopes for user, manager, and admin roles', async () => {
  const dbPath = path.join(os.tmpdir(), `employee-controller-${Date.now()}-${Math.random()}.db`);
  const database = initDatabase(dbPath);
  const controller = new AppController(database);
  const { createUser } = require('../db');

  try {
    const db = await database;
    const admin = await createUser({ name: 'Admin', email: 'admin@company.com', password: 'Password@1', role: 'admin', db });
    const manager = await createUser({ name: 'Manager', email: 'manager@company.com', password: 'Password@1', role: 'manager', db });
    const employeeUser = await createUser({ name: 'Employee', email: 'employee@company.com', password: 'Password@1', role: 'user', db });
    const otherUser = await createUser({ name: 'Other', email: 'other@company.com', password: 'Password@1', role: 'user', db });

    const created = responseCapture();
    await controller.handle({ method: 'POST', originalUrl: '/api/employees', body: { userId: employeeUser.id, employeeCode: 'EMP-101', department: 'Engineering', designation: 'Developer', phone: '9876543210' }, user: manager }, created);
    assert.equal(created.statusCode, 201);
    assert.equal(created.payload.employee.managerId, manager.id);

    const employeeList = responseCapture();
    await controller.handle({ method: 'GET', originalUrl: '/api/employees', user: employeeUser }, employeeList);
    assert.equal(employeeList.payload.employees.length, 1);
    assert.equal(employeeList.payload.employees[0].userId, employeeUser.id);

    const denied = responseCapture();
    await controller.handle({ method: 'GET', originalUrl: `/api/employees/${created.payload.employee.id}`, user: otherUser }, denied);
    assert.equal(denied.statusCode, 403);

    const updated = responseCapture();
    await controller.handle({ method: 'PUT', originalUrl: `/api/employees/${created.payload.employee.id}`, body: { employeeCode: 'EMP-101', department: 'Platform', designation: 'Senior Developer', phone: '9876543210' }, user: employeeUser }, updated);
    assert.equal(updated.statusCode, 200);
    assert.equal(updated.payload.employee.department, 'Platform');
    assert.equal(updated.payload.employee.managerId, manager.id);

    const deactivated = responseCapture();
    await controller.handle({ method: 'DELETE', originalUrl: `/api/employees/${created.payload.employee.id}`, user: admin }, deactivated);
    assert.equal(deactivated.statusCode, 204);
  } finally {
    const db = await database;
    await new Promise((resolve) => db.close(resolve));
    await fs.rm(dbPath, { force: true });
  }
});

test('returns authenticated user details for /api/me', async () => {
  const controller = new AppController();

  let payload;
  const res = {
    status(code) {
      return this;
    },
    json(body) {
      payload = body;
      return this;
    },
  };

  await controller.handle({ method: 'GET', originalUrl: '/api/me', url: '/api/me', user: { id: 7, name: 'Asha', email: 'asha@example.com', role: 'user' } }, res);
  assert.equal(payload.user.name, 'Asha');
  assert.equal(payload.user.email, 'asha@example.com');
});

test('rejects incorrect credentials and returns a token for valid credentials', async () => {
  const dbPath = path.join(os.tmpdir(), `auth-controller-${Date.now()}-${Math.random()}.db`);
  const database = initDatabase(dbPath);
  const controller = new AppController(database);

  try {
    const registration = responseCapture();
    await controller.handle({ method: 'POST', originalUrl: '/api/register', body: { name: 'Asha', email: ' ASHA@example.com ', password: 'Correct@123' } }, registration);
    assert.equal(registration.statusCode, 201);
    assert.equal(registration.payload.user.email, 'asha@example.com');

    const duplicateRegistration = responseCapture();
    await controller.handle({ method: 'POST', originalUrl: '/api/register', body: { name: 'Asha', email: 'asha@example.com', password: 'Correct@123' } }, duplicateRegistration);
    assert.equal(duplicateRegistration.statusCode, 409);
    assert.equal(duplicateRegistration.payload.field, 'email');

    const invalidLogin = responseCapture();
    await controller.handle({ method: 'POST', originalUrl: '/api/login', body: { email: 'asha@example.com', password: 'wrong-password' } }, invalidLogin);
    assert.equal(invalidLogin.statusCode, 401);
    assert.equal(invalidLogin.payload.error, 'Invalid email or password');

    const validLogin = responseCapture();
    await controller.handle({ method: 'POST', originalUrl: '/api/login', body: { email: 'asha@example.com', password: 'Correct@123' } }, validLogin);
    assert.equal(validLogin.statusCode, 403);
    assert.equal(validLogin.payload.error, 'Your account is pending admin approval');

    const managerRegistration = responseCapture();
    const managerController = new AppController(database);
    const { createUser } = require('../db');
    await createUser({ name: 'Mira', email: 'mira@example.com', password: 'manager-password', role: 'manager', status: 'active', db: await database });

    await managerController.handle({ method: 'POST', originalUrl: '/api/manager/login', body: { email: 'mira@example.com', password: 'manager-password' } }, managerRegistration);
    assert.equal(managerRegistration.statusCode, 200);
    assert.equal(managerRegistration.payload.user.role, 'manager');

    const userManagerLogin = responseCapture();
    await managerController.handle({ method: 'POST', originalUrl: '/api/manager/login', body: { email: 'asha@example.com', password: 'Correct@123' } }, userManagerLogin);
    assert.equal(userManagerLogin.statusCode, 403);

    const invalidRegistration = responseCapture();
    await controller.handle({ method: 'POST', originalUrl: '/api/register', body: { name: 'Asha99', email: 'not-an-email', password: 'weak' } }, invalidRegistration);
    assert.equal(invalidRegistration.statusCode, 400);
    assert.equal(invalidRegistration.payload.field, 'name');
  } finally {
    const db = await database;
    await new Promise((resolve) => db.close(resolve));
    await fs.rm(dbPath, { force: true });
  }
});

test('supports admin approval and manager/employee task workflow', async () => {
  const dbPath = path.join(os.tmpdir(), `task-workflow-${Date.now()}-${Math.random()}.db`);
  const database = initDatabase(dbPath);
  const controller = new AppController(database);
  const { createUser } = require('../db');

  try {
    const admin = await createUser({ name: 'Admin', email: 'admin@example.com', password: 'Admin@123', role: 'admin', status: 'active', db: await database });
    const manager = await createUser({ name: 'Manager', email: 'manager@example.com', password: 'Manager@123', role: 'manager', status: 'active', db: await database });
    const employee = await createUser({ name: 'Employee', email: 'employee@example.com', password: 'Employee@123', role: 'user', status: 'active', db: await database });

    const pendingUser = await createUser({ name: 'Pending User', email: 'pending@example.com', password: 'Pending@123', role: 'user', status: 'pending', db: await database });

    const approveRes = responseCapture();
    await controller.handle({ method: 'PUT', originalUrl: `/api/admin/users/${pendingUser.id}`, body: { status: 'active', role: 'user' }, user: admin }, approveRes);
    assert.equal(approveRes.statusCode, 200);

    const taskCreateRes = responseCapture();
    await controller.handle({ method: 'POST', originalUrl: '/api/tasks', body: { title: 'Ship feature', description: 'Prepare release notes', priority: 'high', dueDate: '2026-07-30', assignedTo: employee.id }, user: manager }, taskCreateRes);
    assert.equal(taskCreateRes.statusCode, 201);

    const employeeTasksRes = responseCapture();
    await controller.handle({ method: 'GET', originalUrl: '/api/tasks', user: employee }, employeeTasksRes);
    assert.equal(employeeTasksRes.statusCode, 200);
    assert.equal(employeeTasksRes.payload.tasks.length, 1);

    const statusUpdateRes = responseCapture();
    await controller.handle({ method: 'PATCH', originalUrl: `/api/tasks/${taskCreateRes.payload.task.id}/status`, body: { status: 'in_progress' }, user: employee }, statusUpdateRes);
    assert.equal(statusUpdateRes.statusCode, 200);
    assert.equal(statusUpdateRes.payload.task.status, 'in_progress');
  } finally {
    const db = await database;
    await new Promise((resolve) => db.close(resolve));
    await fs.rm(dbPath, { force: true });
  }
});
