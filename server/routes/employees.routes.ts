import { Router } from 'express';
import * as employees from '../controllers/employees.controller';

const router = Router();

// ORDER MATTERS: specific paths before parameterized
router.get('/employees/managers', employees.searchManagers);
router.get('/employees/users', employees.searchUsersHandler);
router.get('/employees', employees.listEmployees);
router.post('/employees', employees.createEmployee);
router.get('/employees/:id', employees.getEmployee);
router.put('/employees/:id', employees.updateEmployee);
router.delete('/employees/:id', employees.deleteEmployee);

export default router;
