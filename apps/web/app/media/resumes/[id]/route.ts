import { canRevealPrivate } from "@/lib/marketplace/access";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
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
      if (resumeDoc) {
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

  const profile = await marketplace.profile(id);
  if (!profile?.resumeFile) {
    return new Response(null, { status: 404 });
  }
  if (!canRevealPrivate(viewer, profile.userId)) {
    return Response.json(
      { code: "subscription_required", detail: "An active employer package is required to download this resume." },
      { status: 403 },
    );
  }
  const file = await marketplace.resume(id);
  if (!file) {
    return new Response(null, { status: 404 });
  }
  const filename = file.filename.replace(/["\r\n]/g, "") || "resume.pdf";
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
