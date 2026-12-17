import { app } from './app';
import { config } from './config/env';
import { db } from './database';
import { runMigrations } from './database/migrate';
import { seedDatabase } from './database/seed';

async function startServer() {
  try {
    console.log('[SERVER] Initializing database...');
    await db.init();
    await runMigrations();

    // Auto-seed if running in development mode
    const count = await db.query(`SELECT COUNT(*) as count FROM users`);
    if (parseInt(count.rows[0]?.count || '0', 10) === 0) {
      console.log('[SERVER] Empty database detected. Seeding initial test data...');
      await seedDatabase();
    }

    app.listen(config.port, () => {
      console.log(`====================================================`);
      console.log(`🎓 University Meal Management System - Backend`);
      console.log(`🚀 Server running on http://localhost:${config.port}`);
      console.log(`🛡️  Database: ${db.isEmbedded() ? 'Embedded PostgreSQL (PGlite)' : 'PostgreSQL Pool'}`);
      console.log(`🔒 Security: Helmet, Rate-Limit, Strict Server Auth`);
      console.log(`====================================================`);
    });
  } catch (err) {
    console.error('[SERVER_FATAL] Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
