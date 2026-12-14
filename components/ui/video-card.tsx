"use client";

import { memo } from "react";
import { Trash2, VideoOff } from "lucide-react";
import type { CandidateVideoRow } from "@/lib/server/repositories/candidate-profiles.repository";
import { Badge } from "./badge";
import { Button } from "./button";
import styles from "./video-card.module.css";

export type VideoCardProps = {
  video: CandidateVideoRow;
  onDelete: (videoId: string) => void;
  isPending: boolean;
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

function VideoCardBase({ video, onDelete, isPending }: VideoCardProps) {
  const kindLabel = video.kind === "guided" ? "Guided" : "General";
  const languageLabel = video.language === "kiswahili" ? "Kiswahili" : "English";
  return (
    <div className={styles.card}>
      <div className={styles.media}>
        {video.cloudinary_url ? (
          <video
            className={styles.video}
            src={video.cloudinary_url}
            controls
            preload="metadata"
          />
        ) : (
          <div className={styles.unavailable}>
            <VideoOff size={32} aria-hidden="true" />
            <span>Video unavailable</span>
          </div>
        )}
      </div>
      <div className={styles.body}>
        <div className={styles.badges}>
          <Badge tone="info">{kindLabel}</Badge>
          <Badge tone="neutral">{languageLabel}</Badge>
        </div>
        <dl className={styles.meta}>
          <div className={styles.metaRow}>
            <dt>Size</dt>
            <dd>{formatSize(video.size_bytes)}</dd>
          </div>
          {video.duration_seconds ? (
            <div className={styles.metaRow}>
              <dt>Duration</dt>
              <dd>{Math.round(video.duration_seconds)}s</dd>
            </div>
          ) : null}
          <div className={styles.metaRow}>
            <dt>Uploaded</dt>
            <dd>{formatDate(video.created_at)}</dd>
          </div>
        </dl>
        <Button
          type="button"
          variant="danger"
          size="sm"
          loading={isPending}
          onClick={() => onDelete(video.id)}
          className={styles.deleteButton}
        >
          <Trash2 size={14} aria-hidden="true" />
          Delete
        </Button>
      </div>
    </div>
  );
}

export const VideoCard = memo(VideoCardBase);