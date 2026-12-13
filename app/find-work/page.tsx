import { redirect } from "next/navigation";
import { getOptionalViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function FindWorkPage() {
  const viewer = await getOptionalViewer();
  if (viewer && !viewer.isAdmin && viewer.role === "employer") {
    redirect("/employer/dashboard");
  }
  redirect("/jobs");
}
