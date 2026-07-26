import { Router } from 'express';
import * as audit from '../controllers/audit.controller';

const router = Router();

router.get('/admin/audit', audit.listAudit);

export default router;
