import { redirect } from "next/navigation";
import { RoleChooser } from "@/components/role-chooser";
import { getOptionalViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function GetStartedPage() {
  const viewer = await getOptionalViewer();
  if (!viewer) {
    redirect("/sign-in");
  }
  if (viewer.isAdmin) {
    redirect("/admin");
  }
  if (viewer.role === "candidate" || viewer.role === "employer") {
    redirect("/profile");
  }

  return <RoleChooser />;
}
