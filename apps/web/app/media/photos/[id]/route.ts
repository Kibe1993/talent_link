import { getOptionalViewer } from "@/lib/marketplace/queries";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { getPublicUrl } from "@/lib/server/storage";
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
    if (!sbProfile) {
      return new Response(null, { status: 404 });
    }
    if (sbProfile.visibility !== "visible" && viewer?.id !== sbProfile.user_id) {
      return new Response(null, { status: 404 });
    }
    const docs = await candidateProfilesRepository.listDocuments(id);
    const photoDoc = docs.find((d) => d.kind === "photo");
    if (!photoDoc) {
      return new Response(null, { status: 404 });
    }
    if (photoDoc.cloudinary_url) {
      return Response.redirect(photoDoc.cloudinary_url, 302);
    }
    if (photoDoc.storage_key) {
      const publicUrl = getPublicUrl("candidate-photos", photoDoc.storage_key);
      return Response.redirect(publicUrl, 302);
    }
    return new Response(null, { status: 404 });
  } catch (err) {
    log.warn("media.photo.lookup_failed", {
      id,
      err: err instanceof Error ? err.message : String(err),
    });
    return new Response(null, { status: 404 });
  }
}
