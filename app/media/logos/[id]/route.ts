import { employerProfilesRepository } from "@/lib/server/repositories/employer-profiles.repository";
import { log } from "@/lib/server/logger";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9-]+$/.test(id)) {
    return new Response(null, { status: 404 });
  }

  try {
    const profile = await employerProfilesRepository.findByUserId(id);
    if (!profile) {
      log.warn("media.logo.profile_not_found", { id });
      return new Response(null, { status: 404 });
    }
    if (profile.logo_cloudinary_url) {
      log.info("media.logo.redirect", { id, url: profile.logo_cloudinary_url });
      return Response.redirect(profile.logo_cloudinary_url, 302);
    }
    log.warn("media.logo.no_url", { id, profileId: profile.id });
    return new Response(null, { status: 404 });
  } catch (err) {
    log.warn("media.logo.lookup_failed", {
      id,
      err: err instanceof Error ? err.message : String(err),
    });
    return new Response(null, { status: 404 });
  }
}
