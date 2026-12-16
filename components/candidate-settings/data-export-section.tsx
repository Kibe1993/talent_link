"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import styles from "./sections.module.css";

export function DataExportSection() {
  const [pending, setPending] = useState(false);

  function handleExport(format: "json" | "csv") {
    setPending(true);
    window.location.assign(`/api/v1/candidates/export?format=${format}`);
    setTimeout(() => setPending(false), 2000);
  }

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Data export</h2>
      <p className={styles.sectionDescription}>
        Download a copy of your profile, documents, videos, and application history.
      </p>

      <div className={styles.exportButtons}>
        <Button type="button" variant="primary" onClick={() => handleExport("json")} disabled={pending}>
          <Download size={16} aria-hidden="true" />
          {" "}Export as JSON
        </Button>
        <Button type="button" variant="outline" onClick={() => handleExport("csv")} disabled={pending}>
          <Download size={16} aria-hidden="true" />
          {" "}Export as CSV
        </Button>
      </div>

      {pending ? <p className={styles.pendingNotice}>Preparing your download…</p> : null}
    </section>
  );
}