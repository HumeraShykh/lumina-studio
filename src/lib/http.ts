export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function assertSameOriginMutation(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (site) return jsonError("This request was blocked.", 403);
  const origin = request.headers.get("origin");
  if (!origin) return jsonError("This request was blocked.", 403);
  try {
    const originHost = new URL(origin).host;
    const requestHost = new URL(request.url).host;
    if (originHost === requestHost) return null;
  } catch {
    return jsonError("This request was blocked.", 403);
  }
  return null;
}
