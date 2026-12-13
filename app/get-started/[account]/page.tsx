import { notFound, redirect } from "next/navigation";
import { isAccount } from "@/lib/marketplace/accounts";

export default async function StartAccountPage({ params }: { params: Promise<{ account: string }> }) {
  const accountValue = (await params).account;
  if (!isAccount(accountValue)) {
    notFound();
  }
  redirect(`/auth/${accountValue}`);
}
