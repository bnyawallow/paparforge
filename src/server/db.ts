import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const isVercel = Boolean(process.env.VERCEL);
const isProd = process.env.NODE_ENV === 'production';
const dbDir = isVercel
  ? path.join('/tmp', 'papar_data')
  : isProd
    ? path.join(process.cwd(), 'papar_data')
    : process.cwd();

// Ensure db directory exists before initializing database
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.join(dbDir, 'users.db');
const db = new Database(dbPath);

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    email TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    is_active INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    name TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);

  CREATE TABLE IF NOT EXISTS published_experiences (
    id TEXT PRIMARY KEY,
    html TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Seed or sync admin account only when configured via server environment variables
const envAdminUsername = (process.env.ADMIN_USERNAME || '').trim();
const envAdminPassword = process.env.ADMIN_PASSWORD || '';

if (envAdminUsername && envAdminPassword) {
  const existingAdmin = db.prepare('SELECT id FROM users WHERE username = ?').get(envAdminUsername) as { id: string } | undefined;
  const hash = bcrypt.hashSync(envAdminPassword, bcrypt.genSaltSync(10));
  if (existingAdmin) {
    db.prepare('UPDATE users SET password_hash = ?, role = ?, is_active = 1 WHERE id = ?').run(hash, 'admin', existingAdmin.id);
  } else {
    db.prepare(`
      INSERT INTO users (id, username, password_hash, email, role, is_active)
      VALUES (?, ?, ?, ?, 'admin', 1)
    `).run(crypto.randomUUID(), envAdminUsername, hash, process.env.ADMIN_EMAIL || null);
  }
}

export { db };
