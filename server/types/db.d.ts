declare module '../db' {
  export function initDatabase(dbPath?: string): any;
  export function createUser(args: any): any;
  export function findUserByEmail(args: any): any;
  export function authenticateUser(args: any): any;
  export function listUsers(db: any): any;
}
