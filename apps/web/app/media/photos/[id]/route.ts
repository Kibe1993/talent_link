import { marketplace } from "@/lib/marketplace/store";
import { getViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9-]+$/.test(id)) {
    return new Response(null, { status: 404 });
  }
  const profile = await marketplace.profile(id);
  if (!profile?.photoFile) {
    return new Response(null, { status: 404 });
  }
  const viewer = await getViewer();
  if (!profile.visible && viewer?.id !== profile.userId) return new Response(null, { status: 404 });
  const photo = await marketplace.photo(id);
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo.bytes), {
    headers: {
      "Content-Type": photo.type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
