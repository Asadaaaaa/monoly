import { getDb, closeDb } from '../config/db.js';

const db = getDb();
const count = db.prepare('SELECT COUNT(*) as total FROM cosmetics').get().total;
console.log(`SQLite initialized & seeded (${count} cosmetics ready).`);
closeDb();
