"use client";

import { useEffect, useMemo } from "react";
import styles from "./file-preview.module.css";

export type FilePreviewProps = {
  file: File;
  onClose: () => void;
};

function isPdf(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function isImage(file: File): boolean {
  return file.type.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif)$/i.test(file.name);
}

export function FilePreview({ file, onClose }: FilePreviewProps) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);

  useEffect(() => {
    return () => URL.revokeObjectURL(url);
  }, [url]);

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <span className={styles.fileName}>{file.name}</span>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close preview">×</button>
        </div>
        <div className={styles.body}>
          {url && isPdf(file) ? (
            <iframe src={url} className={styles.iframe} title={`Preview of ${file.name}`} />
          ) : url && isImage(file) ? (
            <img src={url} alt={`Preview of ${file.name}`} className={styles.image} />
          ) : (
            <div className={styles.unsupported}>
              <p>Preview not available for this file type.</p>
              <p className={styles.fileName}>{file.name}</p>
              <p className={styles.fileInfo}>{file.type || "Unknown type"} · {formatSize(file.size)}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}