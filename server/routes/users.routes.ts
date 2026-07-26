import { Router } from 'express';
import * as users from '../controllers/users.controller';

const router = Router();

router.get('/admin/dashboard', users.adminDashboard);
router.get('/admin/users', users.listUsers);
router.post('/admin/users', users.createUser);
router.put('/admin/users/:id', users.updateUser);
router.delete('/admin/users/:id', users.deleteUser);

export default router;
