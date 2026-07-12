// Best-effort Redis cache (Floci ElastiCache / real ElastiCache).
// Every op is guarded: if Redis is unavailable, the app silently uses the DB.
import Redis from "ioredis";

const url = process.env.REDIS_URL || "redis://localhost:6379";
export const redis = new Redis(url, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  retryStrategy: () => null,
});

let ready = false;
redis.connect()
  .then(() => { ready = true; console.log("Redis cache connected"); })
  .catch((e) => console.warn("Redis unavailable — caching disabled:", e.message));
redis.on("error", () => { ready = false; });

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (!ready) return null;
  try { const v = await redis.get(key); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
}
export async function cacheSet(key: string, val: unknown, ttlSeconds = 60): Promise<void> {
  if (!ready) return;
  try { await redis.set(key, JSON.stringify(val), "EX", ttlSeconds); } catch { /* ignore */ }
}
export async function cacheDel(pattern: string): Promise<void> {
  if (!ready) return;
  try { const keys = await redis.keys(pattern); if (keys.length) await redis.del(...keys); } catch { /* ignore */ }
}
