"use client";

import { useState, useTransition } from "react";
import type { CandidateVideoRow } from "@/lib/server/repositories/candidate-profiles.repository";
import { deleteVideoAction } from "@/lib/marketplace/actions";
import { VideoCard } from "./video-card";
import styles from "./video-gallery.module.css";

export type VideoGalleryProps = {
  videos: CandidateVideoRow[];
  profileId: string;
};

export function VideoGallery({ videos, profileId }: VideoGalleryProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function handleDelete(videoId: string) {
    const confirmed = window.confirm("Delete this video? This action cannot be undone.");
    if (!confirmed) return;
    setError(null);
    setDeletingId(videoId);
    startTransition(async () => {
      const result = await deleteVideoAction({ videoId, profileId });
      if (!result.ok) {
        setError(result.error ?? "Could not delete the video.");
      }
      setDeletingId(null);
    });
  }

  return (
    <div className={styles.gallery}>
      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      <div className={styles.grid}>
        {videos.map((video) => (
          <VideoCard
            key={video.id}
            video={video}
            onDelete={handleDelete}
            isPending={pending && deletingId === video.id}
          />
        ))}
      </div>
    </div>
  );
}