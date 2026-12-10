import { MapPin } from "lucide-react";
import axios from "axios";
import { apiClient, serverApiUrl } from "@/lib/api";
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
    const response = await apiClient.get<unknown>(serverApiUrl("/v1/counties"), { headers: { "Cache-Control": "no-cache" } });
    const body: unknown = response.data;
    if (!Array.isArray(body)) {
      return { ok: false, message: t("counties.error") };
    }
    const counties = body.filter(isCounty);
    return { ok: true, counties };
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      const body: unknown = error.response?.data;
      if (isProblem(body)) return { ok: false, message: body.detail };
    }
    return { ok: false, message: t("counties.error") };
  }
}

function isProblem(value: unknown): value is { detail: string } {
  return typeof value === "object" && value !== null && "detail" in value && typeof value.detail === "string";
}

function isCounty(value: unknown): value is County {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.id === "string" && typeof record.code === "string" && typeof record.name === "string";
}
