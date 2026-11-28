import { auth } from "@clerk/nextjs/server";
import { ShieldCheck, ShieldX } from "lucide-react";
import shell from "@/components/shell.module.css";
import { apiUrl, readProblem } from "@/lib/api";
import { clerkConfigured } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!clerkConfigured) {
    return <div className={shell.page}><h1 className={shell.title}>Administration</h1><p className={shell.note}>Clerk and the Go API must be configured before administrator access can be checked.</p></div>;
  }
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) return <AdminState allowed={false} message="Sign in to check administrator access." />;
  let allowed = false;
  let message = "The Go API could not be reached. Administrator access was not granted.";
  try {
    const response = await fetch(apiUrl("/v1/admin/ping"), { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
    if (!response.ok) {
      const problem = await readProblem(response);
      message = problem?.status === 403 ? "This account does not have the administrator role." : problem?.detail ?? "Administrator access could not be checked.";
    } else {
      allowed = true;
      message = "Administrator access is confirmed. Marketplace management screens are not implemented yet; the current Go API only exposes the access check.";
    }
  } catch { /* Keep the fail-closed message. */ }
  return <AdminState allowed={allowed} message={message} />;
}

function AdminState({ allowed, message }: { allowed: boolean; message: string }) {
  const Icon = allowed ? ShieldCheck : ShieldX;
  return (
    <div className={shell.page}>
      <h1 className={shell.title}>Administration</h1>
      <section className={shell.panel}>
        <h2><Icon size={22} aria-hidden="true" /> {allowed ? "Access confirmed" : "Access unavailable"}</h2>
        <p role={allowed ? "status" : "alert"}>{message}</p>
      </section>
    </div>
  );
}
