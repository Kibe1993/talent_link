import { notFound, redirect } from "next/navigation";
import { isAccount } from "@/lib/marketplace/accounts";

export const dynamic = "force-dynamic";

export default async function ContinueAccountPage({ params }: { params: Promise<{ account: string }> }) {
  const accountValue = (await params).account;
  if (!isAccount(accountValue)) {
    notFound();
  }
  redirect(`/auth/${accountValue}/continue`);
}
