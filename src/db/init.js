import { setupDatabase } from './setup.js';

const db = setupDatabase();
db.close();
console.log('Database initialised successfully.');
