"use client";

import { useRef, useState, useTransition, type DragEvent } from "react";
import { Upload, Trash2, AlertCircle, Loader2 } from "lucide-react";
import { toast } from "react-toastify";
import styles from "./video-uploader.module.css";

export type VideoKind = "general" | "guided";
export type VideoLanguage = "english" | "kiswahili";

export interface CandidateVideoRow {
  id: string;
  kind: string;
  language: string;
  cloudinary_url: string | null;
  size_bytes: number;
  duration_seconds: number | null;
}

export interface VideoUploaderProps {
  kind: VideoKind;
  profileId: string;
  existingVideos: CandidateVideoRow[];
  language: VideoLanguage;
  onUploaded: (video: CandidateVideoRow) => void;
  onDeleted: (videoId: string) => void;
}

const MAX_GENERAL = 100_000_000;
const MAX_GUIDED = 150_000_000;
const ACCEPTED_MIME = new Set(["video/mp4", "video/webm"]);

function sizeLimit(kind: VideoKind): number {
  return kind === "guided" ? MAX_GUIDED : MAX_GENERAL;
}

function sizeLabel(kind: VideoKind): string {
  return kind === "guided" ? "150 MB" : "100 MB";
}

function kindLabel(kind: VideoKind): string {
  return kind === "guided" ? "Guided introduction" : "General introduction";
}

export function VideoUploader({
  kind,
  profileId,
  existingVideos,
  language,
  onUploaded,
  onDeleted,
}: VideoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pending, startTransition] = useTransition();
  const videos = existingVideos.filter((v) => v.kind === kind);

  function validateClient(file: File): string | null {
    if (!ACCEPTED_MIME.has(file.type)) {
      return "Unsupported video format. Please upload an MP4 or WebM video.";
    }
    if (file.size > sizeLimit(kind)) {
      return `${kindLabel(kind)} must be ${sizeLabel(kind)} or smaller.`;
    }
    return null;
  }

  function handleUpload(file: File) {
    const error = validateClient(file);
    if (error) {
      toast.error(error);
      return;
    }
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("kind", kind);
        formData.append("language", language);
        const response = await fetch(`/api/v1/candidates/${profileId}/videos`, {
          method: "POST",
          body: formData,
        });
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { detail?: string; error?: string } | null;
          throw new Error(body?.detail ?? body?.error ?? "Upload failed. Please try again.");
        }
        const body = (await response.json()) as { video: CandidateVideoRow };
        onUploaded(body.video);
        toast.success(`${file.name} uploaded.`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Upload failed. Please try again.");
      }
    });
  }

  function handleDelete(videoId: string) {
    startTransition(async () => {
      try {
        const response = await fetch(`/api/v1/candidates/${profileId}/videos/${videoId}`, {
          method: "DELETE",
        });
        if (!response.ok && response.status !== 204) {
          throw new Error("Delete failed. Please try again.");
        }
        onDeleted(videoId);
        toast.success("Video removed.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Delete failed. Please try again.");
      }
    });
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) handleUpload(file);
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h4 className={styles.title}>{kindLabel(kind)}</h4>
        <span className={styles.limit}>MP4 / WebM · up to {sizeLabel(kind)}</span>
      </div>
      <div
        className={[styles.dropzone, dragging ? styles.dragging : "", pending ? styles.busy : ""].filter(Boolean).join(" ")}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => { if (event.key === "Enter") inputRef.current?.click(); }}
        aria-disabled={pending}
      >
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/webm"
          className={styles.input}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) handleUpload(file);
            event.target.value = "";
          }}
          disabled={pending}
        />
        {pending ? (
          <div className={styles.progress}>
            <Loader2 size={22} className={styles.spinner} aria-hidden="true" />
            <span>Uploading…</span>
          </div>
        ) : (
          <div className={styles.placeholder}>
            <Upload size={22} aria-hidden="true" />
            <span>Drag and drop or click to browse</span>
          </div>
        )}
      </div>
      {videos.length > 0 ? (
        <ul className={styles.videoList}>
          {videos.map((video) => (
            <li key={video.id} className={styles.videoItem}>
              {video.cloudinary_url ? (
                <video className={styles.preview} src={video.cloudinary_url} controls preload="metadata" />
              ) : (
                <span className={styles.previewFallback}>Video uploaded</span>
              )}
              <button
                type="button"
                className={styles.deleteButton}
                onClick={() => handleDelete(video.id)}
                disabled={pending}
                aria-label={`Delete ${kindLabel(kind)} video`}
              >
                <Trash2 size={16} aria-hidden="true" /> Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>
          <AlertCircle size={14} aria-hidden="true" /> No {kindLabel(kind).toLowerCase()} uploaded yet.
        </p>
      )}
    </div>
  );
}