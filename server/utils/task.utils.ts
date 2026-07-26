export function normalizeTask(row: any) {
  if (!row) return null;
  const statusMap: Record<string, string> = {
    new: 'open', todo: 'open', open: 'open', in_progress: 'in-progress', 'in-progress': 'in-progress',
    completed: 'completed', done: 'completed',
  };
  const rawStatus = String(row.status || '');
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    status: statusMap[rawStatus] || rawStatus || 'open',
    priority: row.priority || 'medium',
    dueDate: row.due_date || row.dueDate || null,
    assignedTo: row.assigned_to ?? row.assignedTo ?? null,
    assignedToName: row.assigned_to_name || row.assignedToName || null,
    managerName: row.manager_name || null,
    createdBy: row.created_by ?? row.createdBy ?? null,
    createdAt: row.created_at || row.createdAt || null,
  };
}

export async function enrichWithManagerNames(tasks: any[], db: any): Promise<void> {
  // Manager = the user who created the task (only managers/admins create tasks)
  const creatorIds = [...new Set(tasks.filter(t => t?.createdBy != null).map(t => t!.createdBy as number))];
  if (!creatorIds.length) return;
  const placeholders = creatorIds.map(() => '?').join(',');
  const creators: any[] = await new Promise((resolve) => {
    db.all(
      `SELECT id, name FROM users WHERE id IN (${placeholders})`,
      creatorIds,
      (err: Error | null, rows: any[]) => resolve(err ? [] : (rows || []))
    );
  });
  const creatorMap: Record<number, string> = {};
  creators.forEach(r => { creatorMap[r.id] = r.name; });
  tasks.forEach(t => { if (t) t.managerName = creatorMap[t.createdBy] ?? null; });
}
