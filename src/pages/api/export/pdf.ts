import type { APIRoute } from "astro";
import { textToPdf } from "@/lib/pdf";
import { assertSameOriginMutation, jsonError } from "@/lib/http";
import { getRequestUser } from "@/lib/session";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in to export a PDF.", 401);
  const body = (await request.json().catch(() => null)) as { title?: string; text?: string } | null;
  const text = body?.text?.trim() ?? "";
  if (!text) return jsonError("Nothing to export yet.", 400);
  if (text.length > 20000) return jsonError("This transcript is too long to export.", 400);
  const pdf = await textToPdf(body?.title?.slice(0, 80) || "Lumina Studio", text);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="lumina-studio.pdf"',
    },
  });
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
