"use client";

import { memo } from "react";
import { Trash2, FileText, Lock, Download } from "lucide-react";
import type { CandidateDocumentRow } from "@/lib/server/repositories/candidate-profiles.repository";
import { Badge } from "./badge";
import { Button } from "./button";
import styles from "./document-card.module.css";

export type DocumentCardProps = {
  document: CandidateDocumentRow;
  onDelete: (documentId: string) => void;
  isPending: boolean;
  isPrimaryResume?: boolean;
};

const KIND_LABELS: Record<string, string> = {
  cv: "CV/Resume",
  resume: "Resume",
  certificate: "Certificate",
  portfolio: "Portfolio",
  national_id: "National ID",
  photo: "Profile Photo",
};

function formatSize(bytes: number): string {
  const mb = bytes / 1_048_576;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${kb.toFixed(0)} KB`;
}

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function DocumentCardBase({ document: doc, onDelete, isPending, isPrimaryResume }: DocumentCardProps) {
  const kindLabel = KIND_LABELS[doc.kind] ?? doc.kind;
  const filename = doc.original_filename ?? kindLabel;
  const isAdminOnly = doc.acl === "admin-only";
  const isResume = doc.kind === "resume" || doc.kind === "cv";
  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <FileText size={20} aria-hidden="true" />
        <span className={styles.filename}>{filename}</span>
      </div>
      <div className={styles.body}>
        <div className={styles.badges}>
          <Badge tone={isResume ? "success" : "info"}>{kindLabel}</Badge>
          {isPrimaryResume ? <Badge tone="success">Primary Resume</Badge> : null}
          {isAdminOnly ? (
            <Badge tone="neutral" icon={Lock}>Admin only</Badge>
          ) : null}
        </div>
        <dl className={styles.meta}>
          <div className={styles.metaRow}>
            <dt>Size</dt>
            <dd>{formatSize(doc.size_bytes)}</dd>
          </div>
          <div className={styles.metaRow}>
            <dt>Uploaded</dt>
            <dd>{formatDate(doc.created_at)}</dd>
          </div>
        </dl>
        <div className={styles.actions}>
          {doc.cloudinary_url && !isAdminOnly ? (
            <a
              href={doc.cloudinary_url}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.downloadLink}
            >
              <Download size={14} aria-hidden="true" />
              Download
            </a>
          ) : null}
          <Button
            type="button"
            variant="danger"
            size="sm"
            loading={isPending}
            onClick={() => onDelete(doc.id)}
          >
            <Trash2 size={14} aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
}

export const DocumentCard = memo(DocumentCardBase);