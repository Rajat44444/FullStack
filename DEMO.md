Quick Demo — Task Management Backend

Prerequisites:
- Node.js (>=16), npm
- Run backend and frontend in separate terminals

Start backend (server):

```bash
cd server
npm install
npm start
```

Start frontend (Angular dev server):

```bash
cd frontend
npm install
npm start
```

Run tests:

```bash
cd server
npm test
```

Using Postman:
1. Import `server/postman_collection.json` into Postman.
2. Set environment variable `baseUrl` to `http://localhost:3001`.
3. Register a new user (POST /api/register).
4. Login as admin/manager or create admin via DB to test admin flows. Save returned token into `authToken` environment variable.
5. Approve a pending user (PUT /api/admin/users/:id) as admin.
6. Login as manager and create a task (POST /api/tasks).
7. Login as assigned user and PATCH /api/tasks/:id/status to update status.
8. As admin or manager, GET /api/tasks/:id/audit to view historical logs.

Demo talking points for Dev Lead / Tech Architect:
- Local SQLite persistence with schema migration handling.
- JWT auth and middleware-based RBAC.
- Audit logs persisted in `audit_logs` and retrievable via API.
- Frontend scaffold exists; next step is AG-Grid integration and UI wiring to endpoints.
