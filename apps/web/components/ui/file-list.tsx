"use client";

import { useEffect, useRef, useState } from "react";
import { FilePreview } from "./file-preview";
import styles from "./file-list.module.css";

export type FileEntry = {
  file: File;
  error?: string;
};

export type ExistingDocument = {
  storageKey: string;
  name: string;
  size: number;
  mime: string;
};

export type FileListProps = {
  accept?: string;
  maxBytes?: number;
  maxFiles?: number;
  label?: string;
  entries: FileEntry[];
  onChange: (entries: FileEntry[]) => void;
  existingDocuments?: ExistingDocument[];
  onRemoveExisting?: (storageKey: string) => void;
};

const DEFAULT_MAX_BYTES = 5_000_000;
const DEFAULT_MAX_FILES = 5;

const PERMITTED_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getExtension(name: string): string {
  const parts = name.split(".");
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : "";
}

function isPermitted(file: File): boolean {
  if (PERMITTED_TYPES.includes(file.type)) return true;
  const ext = getExtension(file.name);
  return ext === "pdf" || ext === "jpg" || ext === "jpeg" || ext === "png" || ext === "webp";
}

export function FileList({
  accept,
  maxBytes = DEFAULT_MAX_BYTES,
  maxFiles = DEFAULT_MAX_FILES,
  label = "Select files",
  entries,
  onChange,
  existingDocuments = [],
  onRemoveExisting,
}: FileListProps) {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const objectUrls = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    return () => {
      for (const url of objectUrls.current.values()) {
        URL.revokeObjectURL(url);
      }
      objectUrls.current.clear();
    };
  }, []);

  function handleSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    const newEntries: FileEntry[] = [];
    for (const file of files) {
      if (entries.length + newEntries.length >= maxFiles) {
        newEntries.push({ file, error: `Maximum ${maxFiles} files.` });
        continue;
      }
      if (!isPermitted(file)) {
        newEntries.push({ file, error: "Unsupported format. Use PDF, JPG, PNG, or WebP." });
        continue;
      }
      if (file.size > maxBytes) {
        newEntries.push({ file, error: `File exceeds ${formatSize(maxBytes)} limit.` });
        continue;
      }
      const isDuplicate = entries.some((e) => e.file.name === file.name && e.file.size === file.size);
      if (isDuplicate) {
        newEntries.push({ file, error: "Duplicate file." });
        continue;
      }
      newEntries.push({ file });
    }
    onChange([...entries, ...newEntries]);
    if (inputRef.current) inputRef.current.value = "";
  }

  function removeEntry(index: number) {
    const next = entries.filter((_, i) => i !== index);
    onChange(next);
    if (previewIndex === index) setPreviewIndex(null);
    else if (previewIndex !== null && previewIndex > index) setPreviewIndex(previewIndex - 1);
  }

  function removeExisting(storageKey: string) {
    onRemoveExisting?.(storageKey);
    setConfirmRemove(null);
  }

  return (
    <div className={styles.wrap}>
      <label className={styles.label}>{label}</label>
      <input
        ref={inputRef}
        type="file"
        accept={accept ?? PERMITTED_TYPES.join(",")}
        multiple={maxFiles > 1}
        onChange={handleSelect}
        className={styles.input}
      />
      {entries.length === 0 && existingDocuments.length === 0 ? (
        <p className={styles.empty}>No files selected.</p>
      ) : null}
      <ul className={styles.list}>
        {existingDocuments.map((doc) => (
          <li key={doc.storageKey} className={styles.existingItem}>
            <div className={styles.fileInfo}>
              <span className={styles.fileName}>{doc.name}</span>
              <span className={styles.fileMeta}>{getExtension(doc.name)} · {formatSize(doc.size)} · stored</span>
            </div>
            {confirmRemove === doc.storageKey ? (
              <div className={styles.confirm}>
                <button type="button" className={styles.confirmYes} onClick={() => removeExisting(doc.storageKey)}>Confirm delete</button>
                <button type="button" className={styles.confirmNo} onClick={() => setConfirmRemove(null)}>Cancel</button>
              </div>
            ) : (
              <button type="button" className={styles.remove} onClick={() => setConfirmRemove(doc.storageKey)} aria-label={`Remove ${doc.name}`}>Remove</button>
            )}
          </li>
        ))}
        {entries.map((entry, index) => (
          <li key={`${entry.file.name}-${index}`} className={styles.item}>
            <div className={styles.fileInfo}>
              <span className={styles.fileName}>{entry.file.name}</span>
              <span className={styles.fileMeta}>{getExtension(entry.file.name)} · {formatSize(entry.file.size)}</span>
            </div>
            {entry.error ? (
              <span className={styles.error}>{entry.error}</span>
            ) : (
              <div className={styles.actions}>
                <button type="button" className={styles.preview} onClick={() => setPreviewIndex(index)}>Preview</button>
                <button type="button" className={styles.remove} onClick={() => removeEntry(index)} aria-label={`Remove ${entry.file.name}`}>Remove</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {previewIndex !== null && entries[previewIndex] ? (
        <FilePreview file={entries[previewIndex].file} onClose={() => setPreviewIndex(null)} />
      ) : null}
    </div>
  );
}