import { marketplace } from "@/lib/marketplace/store";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { getPublicUrl, isPublicBucket } from "@/lib/server/storage";
import { log } from "@/lib/server/logger";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9-]+$/.test(id)) {
    return new Response(null, { status: 404 });
  }
  const viewer = await getOptionalViewer();

  try {
    const sbProfile = await candidateProfilesRepository.findById(id);
    if (sbProfile) {
      const docs = await candidateProfilesRepository.listDocuments(id);
      const photoDoc = docs.find((d) => d.kind === "photo");
      if (photoDoc) {
        if (sbProfile.visibility !== "visible" && viewer?.id !== sbProfile.user_id) {
          return new Response(null, { status: 404 });
        }
        const bucket = "candidate-photos";
        if (isPublicBucket(bucket)) {
          const publicUrl = getPublicUrl(bucket, photoDoc.storage_key);
          return Response.redirect(publicUrl, 302);
        }
      }
    }
  } catch (err) {
    log.warn("media.photo.supabase_lookup_failed", {
      id,
      err: err instanceof Error ? err.message : String(err),
    });
  }

  const profile = await marketplace.profile(id);
  if (!profile?.photoFile) {
    return new Response(null, { status: 404 });
  }
  if (!profile.visible && viewer?.id !== profile.userId) return new Response(null, { status: 404 });
  const photo = await marketplace.photo(id);
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo.bytes), {
    headers: {
      "Content-Type": photo.type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
