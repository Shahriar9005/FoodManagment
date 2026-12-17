import fs from 'fs';
import path from 'path';
import { db } from './index';

export async function runMigrations() {
  console.log('[MIGRATE] Running database migrations...');
  await db.init();

  const schemaPath = path.resolve(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf-8');

  const cleanSql = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//gm, '');

  const statements = cleanSql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const statement of statements) {
    try {
      console.log(`[MIGRATE] Executing: ${statement.substring(0, 40).replace(/\n/g, ' ')}...`);
      await db.query(statement);
    } catch (err: any) {
      // In case an extension command fails because it's already built-in, log and continue
      if (statement.includes('EXTENSION') && (err.message.includes('not available') || err.message.includes('already exists'))) {
        continue;
      }
      console.error(`[MIGRATE] Error executing statement: ${statement.substring(0, 50)}...`, err.message);
      throw err;
    }
  }

  console.log('[MIGRATE] All database tables, indexes, and constraints created successfully.');
}

if (require.main === module) {
  runMigrations()
    .then(() => {
      console.log('[MIGRATE] Done.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[MIGRATE] Migration failed:', err);
      process.exit(1);
    });
}
