import { CREDIT_COSTS, type ToolId } from "./config";
import { sql, sqlOne } from "./db";
import { newId } from "./ids";
import type { SessionUser } from "./session";

export async function spendCredits(
  user: SessionUser,
  tool: ToolId,
  detail: string,
): Promise<{ ok: true; credits: number; usageId: string } | { ok: false; error: string }> {
  const cost = CREDIT_COSTS[tool];
  const updated = await sqlOne<{ credits: number }>(
    "update users set credits = credits - $2 where id = $1 and credits >= $2 returning credits",
    [user.id, cost],
  );
  if (!updated) {
    return {
      ok: false,
      error: `Not enough credits. This tool costs ${cost} credit${cost === 1 ? "" : "s"}.`,
    };
  }
  const usageId = newId("use_");
  await sql(
    "insert into usage_events (id, user_id, tool, credits, status, detail) values ($1, $2, $3, $4, $5, $6)",
    [usageId, user.id, tool, cost, "started", detail.slice(0, 240)],
  );
  return { ok: true, credits: Number(updated.credits), usageId };
}

export async function finishUsage(usageId: string, status: "ok" | "error", detail = "") {
  await sql("update usage_events set status = $2, detail = $3 where id = $1", [
    usageId,
    status,
    detail.slice(0, 240),
  ]);
}

export async function refundCredits(userId: string, tool: ToolId, usageId: string) {
  const cost = CREDIT_COSTS[tool];
  await sql("update users set credits = credits + $2 where id = $1", [userId, cost]);
  await finishUsage(usageId, "error", "refunded");
}

export async function addCredits(userId: string, amount: number, plan?: string) {
  if (plan) {
    await sql(
      "update users set credits = credits + $2, plan = $3, plan_renews_at = now() + interval '30 days' where id = $1",
      [userId, amount, plan],
    );
    return;
  }
  await sql("update users set credits = credits + $2 where id = $1", [userId, amount]);
}
