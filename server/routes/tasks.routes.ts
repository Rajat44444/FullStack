import { Router } from 'express';
import * as tasks from '../controllers/tasks.controller';

const router = Router();

router.get('/tasks', tasks.listTasks);
router.post('/tasks', tasks.createTask);
router.patch('/tasks/:id/status', tasks.patchTaskStatus);
router.get('/tasks/:id/comments', tasks.listComments);
router.post('/tasks/:id/comments', tasks.createComment);
router.get('/tasks/:id/audit', tasks.getTaskAudit);
router.get('/tasks/:id', tasks.getTask);
router.put('/tasks/:id', tasks.updateTask);
router.delete('/tasks/:id', tasks.deleteTask);

export default router;
