import { MapPin } from "lucide-react";
import { apiUrl, readProblem } from "@/lib/api";
import { t } from "@/lib/messages";
import styles from "./counties.module.css";

type County = {
  id: string;
  code: string;
  name: string;
};

export const dynamic = "force-dynamic";

export default async function CountiesPage() {
  const result = await loadCounties();

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>
        <MapPin aria-hidden="true" size={28} />
        {t("counties.title")}
      </h1>
      <p className={styles.lead}>{t("counties.lead")}</p>
      {result.ok ? (
        result.counties.length === 0 ? (
          <p role="status">{t("counties.empty")}</p>
        ) : (
          <ul className={styles.list}>
            {result.counties.map((county) => (
              <li key={county.id}>
                <span>{county.code}</span>
                {county.name}
              </li>
            ))}
          </ul>
        )
      ) : (
        <p className={styles.error} role="alert">
          {result.message}
        </p>
      )}
    </div>
  );
}

async function loadCounties(): Promise<{ ok: true; counties: County[] } | { ok: false; message: string }> {
  try {
    const response = await fetch(apiUrl("/v1/counties"), { cache: "no-store" });
    if (!response.ok) {
      const problem = await readProblem(response);
      return { ok: false, message: problem?.detail ?? t("counties.error") };
    }
    const body: unknown = await response.json();
    if (!Array.isArray(body)) {
      return { ok: false, message: t("counties.error") };
    }
    const counties = body.filter(isCounty);
    return { ok: true, counties };
  } catch {
    return { ok: false, message: t("counties.error") };
  }
}

function isCounty(value: unknown): value is County {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.id === "string" && typeof record.code === "string" && typeof record.name === "string";
}
