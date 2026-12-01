import { loadPublicDeal } from "@/lib/pipeline";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const deal = await loadPublicDeal(token);
  if (!deal) return Response.json({ error: "This client link is not active." }, { status: 404 });
  return Response.json(deal);
}
