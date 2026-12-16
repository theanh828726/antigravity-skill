import pg from 'pg';
import { config } from './config';

// DATE → 'YYYY-MM-DD', TIMESTAMPTZ → ISO string: giữ nguyên định dạng khi đồng bộ qua JSON
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1184, (v) => new Date(v).toISOString());
pg.types.setTypeParser(20, (v) => Number(v));

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
export type Db = pg.Pool | pg.PoolClient;

export async function query<T = any>(text: string, params: unknown[] = [], db: Db = pool): Promise<T[]> {
  return (await db.query(text, params as any[])).rows as T[];
}
export async function one<T = any>(text: string, params: unknown[] = [], db: Db = pool): Promise<T | null> {
  return (await query<T>(text, params, db))[0] ?? null;
}
export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}
