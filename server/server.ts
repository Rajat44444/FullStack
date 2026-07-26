import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import { authenticateToken } from './middleware/auth';
import authRoutes from './routes/auth.routes';
import usersRoutes from './routes/users.routes';
import employeesRoutes from './routes/employees.routes';
import tasksRoutes from './routes/tasks.routes';
import auditRoutes from './routes/audit.routes';

const app = express();
const port = process.env.PORT || 3001;
const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:4200',
  'http://127.0.0.1:4200',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
];
const frontendPath = path.join(__dirname, '..', 'frontend', 'dist', 'frontend', 'browser');

app.use(cors({
  origin(origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json());
app.use(express.static(frontendPath));

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'backend' });
});

app.use(authenticateToken as unknown as (req: Request, res: Response, next: NextFunction) => void);

app.use('/api', authRoutes);
app.use('/api', usersRoutes);
app.use('/api', employeesRoutes);
app.use('/api', tasksRoutes);
app.use('/api', auditRoutes);

app.get('*', (req: Request, res: Response) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'API route not found' });
  }

  return res.sendFile(path.join(frontendPath, 'index.html'));
});

function startServer(portNumber: number | string = port) {
  return app.listen(portNumber, () => {
    console.log(`Server running on http://localhost:${portNumber}`);
  });
}

if (require.main === module) {
  startServer();
}

export { app, startServer };
