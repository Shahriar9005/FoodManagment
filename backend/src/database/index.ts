import { Pool, PoolClient } from 'pg';
import { PGlite } from '@electric-sql/pglite';
import path from 'path';
import fs from 'fs';
import { config } from '../config/env';

export interface QueryResult<T = any> {
  rows: T[];
  rowCount: number;
}

export interface IDatabaseClient {
  query<T = any>(sql: string, params?: any[]): Promise<QueryResult<T>>;
}

class DatabaseService {
  private pool: Pool | null = null;
  private pglite: PGlite | null = null;
  private isPGlite = false;

  async init(inMemory = false) {
    if (this.pool || this.pglite) return;

    if (config.databaseUrl && !inMemory) {
      try {
        console.log('[DB] Connecting to PostgreSQL via DATABASE_URL...');
        this.pool = new Pool({
          connectionString: config.databaseUrl,
          ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
          max: 20,
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 5000,
        });

        // Test connection
        const client = await this.pool.connect();
        await client.query('SELECT 1');
        client.release();
        console.log('[DB] Connected successfully to PostgreSQL server.');
        return;
      } catch (err: any) {
        console.warn(`[DB] Failed to connect to external PostgreSQL (${err.message}). Falling back to embedded PGlite engine.`);
        this.pool = null;
      }
    }

    // Fallback or default embedded PostgreSQL
    const dataDir = inMemory
      ? undefined
      : path.resolve(__dirname, '../../data/pglite');

    if (dataDir && !fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    console.log(`[DB] Initializing embedded PostgreSQL (PGlite) ${inMemory ? 'in-memory' : 'in ' + dataDir}...`);
    this.pglite = new PGlite(dataDir);
    await this.pglite.waitReady;
    this.isPGlite = true;
    console.log('[DB] Embedded PostgreSQL ready.');
  }

  async query<T = any>(sql: string, params?: any[]): Promise<QueryResult<T>> {
    if (!this.pool && !this.pglite) {
      await this.init();
    }

    if (this.pool) {
      const res = await this.pool.query(sql, params);
      return {
        rows: res.rows as T[],
        rowCount: res.rowCount ?? res.rows.length,
      };
    }

    if (this.pglite) {
      const res = await this.pglite.query<T>(sql, params);
      return {
        rows: res.rows as T[],
        rowCount: res.rows.length,
      };
    }

    throw new Error('Database not initialized');
  }

  async transaction<T>(callback: (client: IDatabaseClient) => Promise<T>): Promise<T> {
    if (!this.pool && !this.pglite) {
      await this.init();
    }

    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const dbClient: IDatabaseClient = {
          query: async <R = any>(sql: string, params?: any[]) => {
            const res = await client.query(sql, params);
            return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
          },
        };
        const result = await callback(dbClient);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    if (this.pglite) {
      return await this.pglite.transaction(async (tx) => {
        const dbClient: IDatabaseClient = {
          query: async <R = any>(sql: string, params?: any[]) => {
            const res = await tx.query<R>(sql, params);
            return { rows: res.rows as R[], rowCount: res.rows.length };
          },
        };
        return await callback(dbClient);
      });
    }

    throw new Error('Database not initialized');
  }

  async close() {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
    if (this.pglite) {
      await this.pglite.close();
      this.pglite = null;
    }
  }

  isEmbedded(): boolean {
    return this.isPGlite;
  }
}

export const db = new DatabaseService();
