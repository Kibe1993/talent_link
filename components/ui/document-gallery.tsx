"use client";

import { useState, useTransition } from "react";
import type { CandidateDocumentRow } from "@/lib/server/repositories/candidate-profiles.repository";
import { deleteDocumentAction } from "@/lib/marketplace/actions";
import { DocumentCard } from "./document-card";
import styles from "./document-gallery.module.css";

export type DocumentGalleryProps = {
  documents: CandidateDocumentRow[];
  profileId: string;
};

export function DocumentGallery({ documents, profileId }: DocumentGalleryProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const resumeDocs = documents.filter((d) => d.kind === "resume" || d.kind === "cv");
  const primaryResumeId = resumeDocs.length > 0 ? resumeDocs[0].id : null;

  function handleDelete(documentId: string) {
    const confirmed = window.confirm("Delete this document? This action cannot be undone.");
    if (!confirmed) return;
    setError(null);
    setDeletingId(documentId);
    startTransition(async () => {
      const result = await deleteDocumentAction({ documentId, profileId });
      if (!result.ok) {
        setError(result.error ?? "Could not delete the document.");
      }
      setDeletingId(null);
    });
  }

  return (
    <div className={styles.gallery}>
      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      <div className={styles.grid}>
        {documents.map((doc) => (
          <DocumentCard
            key={doc.id}
            document={doc}
            onDelete={handleDelete}
            isPending={pending && deletingId === doc.id}
            isPrimaryResume={doc.id === primaryResumeId}
          />
        ))}
      </div>
    </div>
  );
}