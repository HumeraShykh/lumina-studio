import type { APIRoute } from "astro";

export const GET: APIRoute = () => {
  const base = process.env.APP_URL?.replace(/\/$/, "") || "http://localhost:3000";
  const body = `User-agent: *\nAllow: /\nDisallow: /account\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\n`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
