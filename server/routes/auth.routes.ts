import { Router } from 'express';
import * as auth from '../controllers/auth.controller';

const router = Router();

router.post('/register', auth.register);
router.post('/login', auth.login);
router.post('/manager/login', auth.managerLogin);
router.post('/admin/login', auth.adminLogin);
router.get('/me', auth.me);
router.get('/manager/dashboard', auth.managerDashboard);

export default router;
