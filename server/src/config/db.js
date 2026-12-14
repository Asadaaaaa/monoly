import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { env } from './env.js';
import { seedCosmetics } from '../db/seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.resolve(__dirname, '../db/schema.sql');

let activeDb = null;

export function createDatabase(dbPath = env.SQLITE_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('foreign_keys = ON');
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);
  seedCosmetics(db);
  return db;
}

export function getDb() {
  if (!activeDb) {
    activeDb = createDatabase(env.SQLITE_PATH);
  }
  return activeDb;
}

export function setDb(dbInstance) {
  if (activeDb && activeDb !== dbInstance) {
    try {
      activeDb.close();
    } catch {
      // ignore already closed
    }
  }
  activeDb = dbInstance;
  return activeDb;
}

export function closeDb() {
  if (activeDb) {
    activeDb.close();
    activeDb = null;
  }
}
