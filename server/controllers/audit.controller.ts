import { Response } from 'express';
import { database } from '../db.instance';
import { AuthenticatedRequest } from '../types';
import * as dbExports from '../db';
const {
  listAuditLogs,
} = (dbExports as any) || {};

export const listAudit = async (req: AuthenticatedRequest, res: Response): Promise<Response> => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  const entityType = typeof req.query.entityType === 'string' ? req.query.entityType : 'task';
  const entityId = req.query.entityId !== undefined ? Number(req.query.entityId) : undefined;
  const page = Number(req.query.page || 1);
  const pageSize = Math.min(Number(req.query.pageSize || 25), 100);
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'id';
  const sortDir = req.query.sortDir === 'ASC' ? 'ASC' : 'DESC';
  const { rows, total } = await listAuditLogs({ db: await database, entityType, entityId, page, pageSize, sortBy, sortDir });
  return res.json({ audit: rows, total, page, pageSize });
};
