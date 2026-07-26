import * as dbExports from './db';
const { initDatabase } = (dbExports as any);
export const database: Promise<any> = initDatabase();
