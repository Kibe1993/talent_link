import { redirect } from "next/navigation";
import { getOptionalViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function FindTalentPage() {
  const viewer = await getOptionalViewer();
  if (viewer && !viewer.isAdmin && viewer.role === "candidate") {
    redirect("/candidate/dashboard");
  }
  redirect("/hire");
}
