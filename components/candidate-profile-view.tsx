"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import shell from "@/components/shell.module.css";
import styles from "./candidate-profile-view.module.css";
import type { CandidateDetails } from "@/lib/marketplace/types";
import { VideoUploader, type CandidateVideoRow } from "@/components/ui/video-uploader";
import type { CandidateDocumentRow } from "@/lib/server/repositories/candidate-profiles.repository";
import { CandidateAvatar } from "@/components/ui/candidate-avatar";

interface CandidateProfileViewProps {
  profileId: string | null;
  name: string;
  email: string;
  headline: string;
  phone: string;
  bio: string;
  years: number;
  skills: string[];
  profileStatus: string;
  photoUrl: string | null;
  details: CandidateDetails | null;
  videos: CandidateVideoRow[];
  documents: CandidateDocumentRow[];
}

export function CandidateProfileView({
  profileId,
  name,
  email,
  headline,
  phone,
  bio,
  years,
  skills,
  profileStatus,
  photoUrl,
  details,
  videos,
  documents,
}: CandidateProfileViewProps) {
  const router = useRouter();
  const [videoList, setVideoList] = useState<CandidateVideoRow[]>(videos);

  const personal = details?.personal;
  const experience = details?.experience ?? [];
  const education = details?.education ?? [];
  const certifications = details?.certifications ?? [];
  const preferences = details?.preferences;
  const socialProfiles = details?.socialProfiles;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.avatarWrap}>
          <CandidateAvatar photoUrl={photoUrl} name={name} size={96} />
        </div>
        <div className={styles.headerInfo}>
          <h2 className={styles.name}>{name}</h2>
          <p className={styles.headline}>{headline}</p>
          <p className={styles.status}>Status: <span className={styles.statusBadge}>{profileStatus}</span></p>
        </div>
        <Link href="/candidate/profile?edit=1" className={styles.editButton}>
          Edit Profile
        </Link>
      </div>

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>About</h3>
        <p className={styles.bio}>{bio || "No bio provided."}</p>
        <div className={styles.infoGrid}>
          <div><span className={styles.label}>Email</span><span className={styles.value}>{email}</span></div>
          <div><span className={styles.label}>Phone</span><span className={styles.value}>{phone}</span></div>
          <div><span className={styles.label}>Years of experience</span><span className={styles.value}>{years}</span></div>
          {personal?.county ? <div><span className={styles.label}>County</span><span className={styles.value}>{personal.county}</span></div> : null}
          {details?.town ? <div><span className={styles.label}>Town</span><span className={styles.value}>{details.town}</span></div> : null}
          {personal?.category ? <div><span className={styles.label}>Category</span><span className={styles.value}>{personal.category}</span></div> : null}
          {preferences?.availability ? <div><span className={styles.label}>Availability</span><span className={styles.value}>{preferences.availability}</span></div> : null}
        </div>
      </section>

      {skills.length > 0 ? (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Skills</h3>
          <div className={styles.skillTags}>
            {skills.map((s, i) => <span key={i} className={styles.skillTag}>{s}</span>)}
          </div>
        </section>
      ) : null}

      {experience.length > 0 ? (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Work Experience</h3>
          {experience.map((exp, i) => (
            <div key={i} className={styles.itemCard}>
              <h4 className={styles.itemTitle}>{exp.title || "Role"}</h4>
              <p className={styles.itemSubtitle}>{exp.employer} {exp.start}{exp.end ? ` – ${exp.end}` : ""}</p>
              {exp.responsibilities ? <p className={styles.itemDetail}>{exp.responsibilities}</p> : null}
              {exp.achievements ? <p className={styles.itemDetail}>{exp.achievements}</p> : null}
            </div>
          ))}
        </section>
      ) : null}

      {education.length > 0 ? (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Education</h3>
          {education.map((edu, i) => (
            <div key={i} className={styles.itemCard}>
              <h4 className={styles.itemTitle}>{edu.qualification || "Qualification"}</h4>
              <p className={styles.itemSubtitle}>{edu.institution} {edu.startYear}{edu.endYear ? ` – ${edu.endYear}` : ""}</p>
            </div>
          ))}
        </section>
      ) : null}

      {certifications.length > 0 ? (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Certifications</h3>
          {certifications.map((cert, i) => (
            <div key={i} className={styles.itemCard}>
              <h4 className={styles.itemTitle}>{cert.name || "Certification"}</h4>
              <p className={styles.itemSubtitle}>{cert.issuer} {cert.issued}{cert.expires ? ` – ${cert.expires}` : ""}</p>
            </div>
          ))}
        </section>
      ) : null}

      {documents.length > 0 ? (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Documents</h3>
          <div className={styles.infoGrid}>
            {documents.map((doc) => (
              <div key={doc.id}>
                <span className={styles.label}>{doc.kind}</span>
                <span className={styles.value}>
                  {doc.original_filename ?? doc.kind} · {Math.round(doc.size_bytes / 1024 * 10) / 10} KB
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Video Introductions</h3>
        {videoList.length > 0 ? (
          <div className={styles.videoGrid}>
            {videoList.map((v) => (
              <div key={v.id} className={styles.videoCard}>
                <video controls className={styles.videoPlayer} src={v.cloudinary_url ?? undefined} />
                <p className={styles.videoMeta}>{v.kind} · {v.language} · {Math.round(v.size_bytes / 1024 / 1024 * 10) / 10} MB</p>
              </div>
            ))}
          </div>
        ) : (
          <p className={styles.empty}>No videos uploaded yet.</p>
        )}
        {profileId ? (
          <VideoUploader
            profileId={profileId}
            kind="general"
            language="english"
            existingVideos={videoList}
            onUploaded={(v) => setVideoList((prev) => [v, ...prev])}
            onDeleted={(vid) => setVideoList((prev) => prev.filter((v) => v.id !== vid))}
          />
        ) : null}
      </section>

      {socialProfiles ? (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Social Profiles</h3>
          <div className={styles.infoGrid}>
            {socialProfiles.linkedin ? <div><span className={styles.label}>LinkedIn</span><span className={styles.value}>{socialProfiles.linkedin}</span></div> : null}
            {socialProfiles.github ? <div><span className={styles.label}>GitHub</span><span className={styles.value}>{socialProfiles.github}</span></div> : null}
            {socialProfiles.portfolio ? <div><span className={styles.label}>Portfolio</span><span className={styles.value}>{socialProfiles.portfolio}</span></div> : null}
            {socialProfiles.twitter ? <div><span className={styles.label}>Twitter</span><span className={styles.value}>{socialProfiles.twitter}</span></div> : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}