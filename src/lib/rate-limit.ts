import { sql } from "./db";

export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<boolean> {
  const now = new Date();
  const rows = await sql<{ count: number; window_start: Date | string }>(
    "select count, window_start from rate_limits where key = $1",
    [key],
  );
  const row = rows[0];
  if (!row) {
    await sql(
      "insert into rate_limits (key, count, window_start) values ($1, 1, $2) on conflict (key) do update set count = 1, window_start = $2",
      [key, now.toISOString()],
    );
    return true;
  }
  const started = new Date(row.window_start).getTime();
  if (now.getTime() - started > windowMs) {
    await sql("update rate_limits set count = 1, window_start = $2 where key = $1", [
      key,
      now.toISOString(),
    ]);
    return true;
  }
  if (row.count >= limit) return false;
  await sql("update rate_limits set count = count + 1 where key = $1", [key]);
  return true;
}
