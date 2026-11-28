"use client";

import { useRef, useState, type DragEvent } from "react";
import { Upload, FileText, X, AlertCircle } from "lucide-react";
import { toast } from "react-toastify";
import styles from "./file-uploader.module.css";

export type FileUploaderKind = "photo" | "cv" | "certificate" | "portfolio" | "video-general" | "video-guided" | "national-id";

export type FileUploaderProps = {
  kind: FileUploaderKind;
  label: string;
  accept: string;
  maxSize: number;
  onUpload: (file: File) => Promise<void>;
  currentFileName?: string | null;
  hint?: string;
};

const kindConfig: Record<FileUploaderKind, { types: string[]; maxLabel: string }> = {
  photo: { types: ["image/jpeg", "image/png", "image/webp"], maxLabel: "2 MB" },
  cv: { types: ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"], maxLabel: "10 MB" },
  certificate: { types: ["application/pdf", "image/jpeg", "image/png"], maxLabel: "5 MB" },
  portfolio: { types: ["application/pdf", "image/jpeg", "image/png", "image/webp"], maxLabel: "10 MB" },
  "video-general": { types: ["video/mp4", "video/webm"], maxLabel: "100 MB" },
  "video-guided": { types: ["video/mp4", "video/webm"], maxLabel: "150 MB" },
  "national-id": { types: ["application/pdf", "image/jpeg", "image/png"], maxLabel: "5 MB" },
};

export function FileUploader({ kind, label, accept, maxSize, onUpload, currentFileName, hint }: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileName, setFileName] = useState<string | null>(currentFileName ?? null);

  function validateFile(file: File): string | null {
    const config = kindConfig[kind];
    if (!config.types.includes(file.type)) {
      return `Unsupported file type. Accepted: ${config.types.join(", ")}`;
    }
    if (file.size > maxSize) {
      return `File is too large. Maximum size is ${config.maxLabel}.`;
    }
    return null;
  }

  async function handleFile(file: File) {
    const error = validateFile(file);
    if (error) {
      toast.error(error);
      return;
    }
    setUploading(true);
    setProgress(0);
    try {
      setProgress(30);
      await onUpload(file);
      setProgress(100);
      setFileName(file.name);
      toast.success(`${file.name} uploaded successfully.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
      setTimeout(() => setProgress(0), 1000);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) {
      handleFile(file);
    }
  }

  return (
    <div className={styles.container}>
      <label className={styles.label}>{label}</label>
      <div
        className={[styles.dropzone, dragging ? styles.dragging : "", uploading ? styles.uploading : ""].filter(Boolean).join(" ")}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => { if (event.key === "Enter") inputRef.current?.click(); }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className={styles.input}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) handleFile(file);
          }}
          disabled={uploading}
        />
        {uploading ? (
          <div className={styles.progressWrap}>
            <div className={styles.progressBar} style={{ width: `${progress}%` }} />
            <span className={styles.progressLabel}>Uploading… {progress}%</span>
          </div>
        ) : fileName ? (
          <div className={styles.fileInfo}>
            <FileText size={20} aria-hidden="true" />
            <span className={styles.fileName}>{fileName}</span>
            <button
              type="button"
              className={styles.removeButton}
              onClick={(event) => {
                event.stopPropagation();
                setFileName(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
              aria-label="Remove file"
            >
              <X size={16} />
            </button>
          </div>
        ) : (
          <div className={styles.placeholder}>
            <Upload size={24} aria-hidden="true" />
            <span>Drag and drop or click to browse</span>
          </div>
        )}
      </div>
      {hint ? <p className={styles.hint}><AlertCircle size={14} aria-hidden="true" /> {hint}</p> : null}
    </div>
  );
}