import pg from "pg";

const { Pool } = pg;
let pool: pg.Pool | undefined;

export async function getPool(): Promise<pg.Pool> {
  if (pool) return pool;
  pool = new Pool(
    process.env.DATABASE_URL
      ? { connectionString: process.env.DATABASE_URL }
      : {
          host: process.env.PGHOST || "localhost",
          port: Number(process.env.PGPORT || 5432),
          user: process.env.PGUSER || "blog",
          password: process.env.PGPASSWORD || "blog",
          database: process.env.PGDATABASE || "blog",
        },
  );
  const c = await pool.connect();
  c.release();
  return pool;
}
