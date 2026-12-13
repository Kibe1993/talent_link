import { auth } from "@clerk/nextjs/server";
import { ShieldCheck } from "lucide-react";
import { serverApiUrl, readProblem, type Problem } from "@/lib/api";
import { clerkConfigured } from "@/lib/config";
import { t } from "@/lib/messages";
import styles from "./dashboard.module.css";

type Account = {
  id: string;
  clerkUserId: string;
  email: string | null;
  status: string;
  roles: string[];
};

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  if (!clerkConfigured) {
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>{t("dashboard.title")}</h1>
        <p role="status">{t("dashboard.setup")}</p>
      </div>
    );
  }

  const { getToken } = await auth();
  const token = await getToken();
  const [account, admin] = await Promise.all([loadAccount(token), loadAdmin(token)]);

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{t("dashboard.title")}</h1>
      <p className={styles.lead}>{t("dashboard.lead")}</p>
      {account.ok ? (
        <dl className={styles.facts}>
          <div>
            <dt>{t("dashboard.clerkId")}</dt>
            <dd>{account.body.clerkUserId}</dd>
          </div>
          <div>
            <dt>{t("dashboard.email")}</dt>
            <dd>{account.body.email ?? t("dashboard.emailEmpty")}</dd>
          </div>
          <div>
            <dt>{t("dashboard.status")}</dt>
            <dd>{account.body.status}</dd>
          </div>
          <div>
            <dt>{t("dashboard.rolesLabel")}</dt>
            <dd>{account.body.roles.length > 0 ? account.body.roles.join(", ") : t("dashboard.rolesEmpty")}</dd>
          </div>
        </dl>
      ) : (
        <p className={styles.error} role="alert">
          {account.message}
        </p>
      )}
      <section className={styles.panel}>
        <h2 className={styles.adminTitle}>
          <ShieldCheck aria-hidden="true" size={22} />
          {t("dashboard.adminTitle")}
        </h2>
        <p role="status">{admin.ok ? t("dashboard.adminAllowed") : admin.message}</p>
      </section>
    </div>
  );
}

async function loadAccount(token: string | null): Promise<{ ok: true; body: Account } | { ok: false; message: string }> {
  const response = await callApi("/v1/me", token);
  if (!response.ok) {
    return response;
  }
  const body: unknown = await response.response.json();
  if (!isAccount(body)) {
    return { ok: false, message: t("dashboard.unreachable") };
  }
  return { ok: true, body };
}

async function loadAdmin(token: string | null): Promise<{ ok: true } | { ok: false; message: string }> {
  const response = await callApi("/v1/admin/ping", token);
  if (!response.ok) {
    return { ok: false, message: response.message };
  }
  return { ok: true };
}

async function callApi(
  path: string,
  token: string | null,
): Promise<{ ok: true; response: Response } | { ok: false; message: string }> {
  if (!token) {
    return { ok: false, message: t("dashboard.missingToken") };
  }
  try {
    const response = await fetch(serverApiUrl(path), {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok) {
      const problem = await readProblem(response);
      return { ok: false, message: problem?.detail ?? fallbackProblem(response.status).detail };
    }
    return { ok: true, response };
  } catch {
    return { ok: false, message: t("dashboard.unreachable") };
  }
}

function isAccount(value: unknown): value is Account {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.clerkUserId === "string" &&
    (typeof record.email === "string" || record.email === null) &&
    typeof record.status === "string" &&
    Array.isArray(record.roles)
  );
}

function fallbackProblem(status: number): Problem {
  return {
    type: "about:blank",
    title: "Request failed",
    status,
    detail: t("dashboard.unreachable"),
    code: "unknown",
  };
}
