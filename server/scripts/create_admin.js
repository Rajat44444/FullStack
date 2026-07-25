#!/usr/bin/env node
const path = require('path');
const { initDatabase, createUser } = require('../db');

async function main() {
  const name = process.argv[2] || 'Administrator';
  const email = process.argv[3] || 'admin@example.com';
  const password = process.argv[4] || 'Admin@123';
  try {
    const db = await initDatabase();
    const user = await createUser({ name, email, password, role: 'admin', status: 'active', db });
    console.log('Admin created:', user);
    process.exit(0);
  } catch (err) {
    console.error('Failed to create admin:', err && err.message ? err.message : err);
    process.exit(1);
  }
}

main();
