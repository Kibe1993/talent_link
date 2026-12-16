"use client";

import { useState } from "react";
import styles from "./candidate-avatar.module.css";
import { logPhotoLoadFailed } from "@/lib/marketplace/actions";

export type CandidateAvatarProps = {
  photoUrl: string | null;
  name: string;
  size?: number;
  className?: string;
  candidateId?: string;
};

function computeInitials(name: string): string {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "TL";
}

export function CandidateAvatar({ photoUrl, name, size = 96, className, candidateId }: CandidateAvatarProps) {
  const [failed, setFailed] = useState(false);
  const showImage = photoUrl && !failed;
  const initials = computeInitials(name);

  return (
    <div
      className={`${styles.wrap} ${className ?? ""}`}
      style={{ width: size, height: size }}
    >
      {showImage ? (
        <img
          className={styles.image}
          src={photoUrl}
          alt={name}
          width={size}
          height={size}
          onError={() => {
            setFailed(true);
            if (photoUrl) {
              void logPhotoLoadFailed({ photoUrl });
            }
          }}
        />
      ) : (
        <div className={styles.fallback} style={{ width: size, height: size }}>
          {initials}
        </div>
      )}
    </div>
  );
}