import { redirect } from "next/navigation";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { requireRole } from "@/lib/server/auth/require-role";

export const dynamic = "force-dynamic";

export default async function FindTalentPage() {
  await requireRole("employer");
  const viewer = await getOptionalViewer();
  if (viewer && !viewer.isAdmin && viewer.role === "candidate") {
    redirect("/candidate/dashboard");
  }
  redirect("/hire");
}
