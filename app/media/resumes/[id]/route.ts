import { canRevealPrivate } from "@/lib/marketplace/access";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { createSignedUrl } from "@/lib/server/storage";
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
      const resumeDoc = docs.find((d) => d.kind === "resume");
      if (resumeDoc && resumeDoc.storage_key) {
        if (!canRevealPrivate(viewer, sbProfile.user_id)) {
          return Response.json(
            { code: "subscription_required", detail: "An active employer package is required to download this resume." },
            { status: 403 },
          );
        }
        const signedUrl = await createSignedUrl("resumes", resumeDoc.storage_key, 300);
        return Response.redirect(signedUrl, 302);
      }
    }
  } catch (err) {
    log.warn("media.resume.supabase_lookup_failed", {
      id,
      err: err instanceof Error ? err.message : String(err),
    });
  }

  return new Response(null, { status: 404 });
}
