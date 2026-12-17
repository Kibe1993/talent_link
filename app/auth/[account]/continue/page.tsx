import { notFound, redirect } from "next/navigation";
import { isAccount } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function AuthContinuePage({ params }: { params: Promise<{ account: string }> }) {
  const account = (await params).account;
  if (!isAccount(account)) {
    notFound();
  }

  const viewer = await getOptionalViewer();
  if (viewer && (viewer.role === "candidate" || viewer.role === "employer")) {
    redirect("/profile");
  }

  redirect("/get-started");
}
