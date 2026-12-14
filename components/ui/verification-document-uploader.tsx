"use client";

import { useRef, useState, useTransition } from "react";
import { Upload, FileText, X, ShieldCheck } from "lucide-react";
import { submitVerificationDocumentsAction } from "@/lib/marketplace/actions";
import { Button } from "./button";
import styles from "./verification-document-uploader.module.css";

export type VerificationDocumentUploaderProps = {
  profileId: string;
  currentStatus: string;
};

const ACCEPTED_TYPES = "application/pdf,image/jpeg,image/png";
const MAX_SIZE = 5 * 1024 * 1024;

export function VerificationDocumentUploader({ profileId, currentStatus }: VerificationDocumentUploaderProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const nationalIdRef = useRef<HTMLInputElement>(null);
  const supportingRef = useRef<HTMLInputElement>(null);
  const [nationalIdName, setNationalIdName] = useState<string | null>(null);
  const [supportingNames, setSupportingNames] = useState<string[]>([]);

  const isVerified = currentStatus === "verified";
  const isPending = currentStatus === "pending";

  function validateFile(file: File): string | null {
    const allowed = ["application/pdf", "image/jpeg", "image/png"];
    if (!allowed.includes(file.type)) {
      return "Unsupported file type. Please upload a PDF, JPEG, or PNG.";
    }
    if (file.size > MAX_SIZE) {
      return "File is too large. Maximum size is 5 MB.";
    }
    return null;
  }

  function handleNationalIdChange() {
    const file = nationalIdRef.current?.files?.[0];
    if (!file) return;
    const err = validateFile(file);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setNationalIdName(file.name);
  }

  function handleSupportingChange() {
    const files = supportingRef.current?.files;
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      const err = validateFile(file);
      if (err) {
        setError(err);
        return;
      }
    }
    setError(null);
    setSupportingNames(Array.from(files).map((f) => f.name));
  }

  function handleSubmit() {
    const nationalIdFile = nationalIdRef.current?.files?.[0];
    if (!nationalIdFile) {
      setError("Please select your national ID document.");
      return;
    }
    setError(null);
    setSuccess(null);
    const formData = new FormData();
    formData.append("profileId", profileId);
    formData.append("nationalId", nationalIdFile);
    const supportingFiles = supportingRef.current?.files;
    if (supportingFiles) {
      for (const file of Array.from(supportingFiles)) {
        formData.append("supporting", file);
      }
    }
    startTransition(async () => {
      const result = await submitVerificationDocumentsAction({ error: "" }, formData);
      if (result.error) {
        setError(result.error);
      } else {
        setSuccess("Documents submitted for review. An administrator will review them within 2–3 business days.");
        setNationalIdName(null);
        setSupportingNames([]);
        if (nationalIdRef.current) nationalIdRef.current.value = "";
        if (supportingRef.current) supportingRef.current.value = "";
      }
    });
  }

  if (isPending) {
    return (
      <div className={styles.container}>
        <p className={styles.pendingMessage}>
          Your documents are in the review queue. An administrator will review them and
          update your status. This typically takes 2–3 business days.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      {isVerified ? (
        <div className={styles.verifiedNotice}>
          <ShieldCheck size={18} aria-hidden="true" />
          <p>You are verified. You can resubmit documents if you want to upgrade your verification tier.</p>
        </div>
      ) : null}

      <div className={styles.field}>
        <label className={styles.label}>National ID document (required)</label>
        <p className={styles.hint}>Upload a clear photo or scan of your national ID. PDF, JPEG, or PNG. Max 5 MB.</p>
        <input
          ref={nationalIdRef}
          type="file"
          accept={ACCEPTED_TYPES}
          onChange={handleNationalIdChange}
          className={styles.fileInput}
        />
        {nationalIdName ? (
          <div className={styles.fileInfo}>
            <FileText size={16} aria-hidden="true" />
            <span>{nationalIdName}</span>
          </div>
        ) : null}
      </div>

      <div className={styles.field}>
        <label className={styles.label}>Supporting documents (optional)</label>
        <p className={styles.hint}>Certificates, references, or other documents. You can select multiple files.</p>
        <input
          ref={supportingRef}
          type="file"
          accept={ACCEPTED_TYPES}
          multiple
          onChange={handleSupportingChange}
          className={styles.fileInput}
        />
        {supportingNames.length > 0 ? (
          <ul className={styles.fileList}>
            {supportingNames.map((name) => (
              <li key={name} className={styles.fileInfo}>
                <FileText size={16} aria-hidden="true" />
                <span>{name}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      {success ? <p role="status" className={styles.success}>{success}</p> : null}

      <Button
        type="button"
        onClick={handleSubmit}
        loading={pending}
        disabled={!nationalIdName}
      >
        <Upload size={14} aria-hidden="true" />
        Submit for verification
      </Button>
    </div>
  );
}