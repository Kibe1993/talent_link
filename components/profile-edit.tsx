"use client";

import { useState, useTransition } from "react";
import { updateCandidateProfileAction } from "@/lib/marketplace/actions";
import { Button } from "@/components/ui/button";
import { CandidateAvatar } from "@/components/ui/candidate-avatar";
import shell from "@/components/shell.module.css";
import styles from "./profile-edit.module.css";

export type ProfileEditProps = {
  profileId: string | null;
  name: string;
  headline: string;
  phone: string;
  bio: string;
  years: number;
  skills: string[];
  field?: string;
  qualification?: string;
  availability?: string;
  rateLabel?: string;
  countyId?: string | null;
  industryId?: string | null;
  occupationId?: string | null;
  photoUrl?: string | null;
  detailsJson?: string;
};

export function ProfileEdit({
  profileId,
  name,
  headline,
  phone,
  bio,
  years,
  skills,
  field = "",
  qualification = "",
  availability = "",
  rateLabel = "",
  countyId = "",
  industryId = "",
  occupationId = "",
  photoUrl = null,
  detailsJson = "",
}: ProfileEditProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    const formData = new FormData(event.currentTarget);
    if (profileId) {
      formData.append("profileId", profileId);
    }
    startTransition(async () => {
      const result = await updateCandidateProfileAction({ error: "" }, formData);
      if (result.error) {
        setError(result.error);
      } else {
        setSuccess("Profile updated successfully.");
      }
    });
  }

  return (
    <div className={shell.page}>
      <div className={styles.header}>
        <CandidateAvatar photoUrl={photoUrl} name={name} size={72} />
        <div>
          <h1 className={shell.title}>Edit your profile</h1>
          <p className={shell.lead}>Update your profile information. Changes take effect immediately.</p>
        </div>
      </div>

      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      {success ? <p role="status" className={styles.success}>{success}</p> : null}

      <form onSubmit={handleSubmit} className={styles.form}>
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Personal Information</legend>
          <div className={styles.field}>
            <label htmlFor="name" className={styles.label}>Full name</label>
            <input id="name" name="name" type="text" defaultValue={name} className={styles.input} required />
          </div>

          <div className={styles.field}>
            <label htmlFor="headline" className={styles.label}>Headline</label>
            <input id="headline" name="headline" type="text" defaultValue={headline} className={styles.input} placeholder="e.g. Senior Software Engineer" />
          </div>

          <div className={styles.field}>
            <label htmlFor="phone" className={styles.label}>Phone</label>
            <input id="phone" name="phone" type="tel" defaultValue={phone} className={styles.input} />
          </div>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Professional Details</legend>
          <div className={styles.field}>
            <label htmlFor="years" className={styles.label}>Years of experience</label>
            <input id="years" name="years" type="number" min={0} max={50} defaultValue={years} className={styles.input} />
          </div>

          <div className={styles.field}>
            <label htmlFor="field" className={styles.label}>Field</label>
            <input id="field" name="field" type="text" defaultValue={field} className={styles.input} placeholder="e.g. Software Engineering" />
          </div>

          <div className={styles.field}>
            <label htmlFor="qualification" className={styles.label}>Qualification</label>
            <input id="qualification" name="qualification" type="text" defaultValue={qualification} className={styles.input} placeholder="e.g. Bachelor's Degree" />
          </div>

          <div className={styles.field}>
            <label htmlFor="availability" className={styles.label}>Availability</label>
            <input id="availability" name="availability" type="text" defaultValue={availability} className={styles.input} placeholder="e.g. Open to work" />
          </div>

          <div className={styles.field}>
            <label htmlFor="rateLabel" className={styles.label}>Rate label</label>
            <input id="rateLabel" name="rateLabel" type="text" defaultValue={rateLabel} className={styles.input} placeholder="e.g. Negotiable" />
          </div>

          <div className={styles.field}>
            <label htmlFor="skills" className={styles.label}>Skills (comma-separated)</label>
            <input id="skills" name="skills" type="text" defaultValue={skills.join(", ")} className={styles.input} placeholder="e.g. React, TypeScript, Node.js" />
          </div>

          <div className={styles.field}>
            <label htmlFor="bio" className={styles.label}>Bio</label>
            <textarea id="bio" name="bio" defaultValue={bio} className={styles.textarea} rows={6} placeholder="Tell employers about yourself..." />
          </div>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Location & Classification</legend>
          <div className={styles.field}>
            <label htmlFor="countyId" className={styles.label}>County ID</label>
            <input id="countyId" name="countyId" type="text" defaultValue={countyId ?? ""} className={styles.input} placeholder="County ID" />
          </div>
          <div className={styles.field}>
            <label htmlFor="industryId" className={styles.label}>Industry ID</label>
            <input id="industryId" name="industryId" type="text" defaultValue={industryId ?? ""} className={styles.input} placeholder="Industry ID" />
          </div>
          <div className={styles.field}>
            <label htmlFor="occupationId" className={styles.label}>Occupation ID</label>
            <input id="occupationId" name="occupationId" type="text" defaultValue={occupationId ?? ""} className={styles.input} placeholder="Occupation ID" />
          </div>
        </fieldset>

        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Extended Details (JSON)</legend>
          <div className={styles.field}>
            <label htmlFor="details" className={styles.label}>Details JSON (experience, education, certifications, preferences, social profiles)</label>
            <textarea id="details" name="details" defaultValue={detailsJson} className={styles.textarea} rows={10} placeholder="{}" />
          </div>
        </fieldset>

        <div className={styles.actions}>
          <Button type="submit" loading={pending}>
            Save changes
          </Button>
          <a href="/candidate/profile" className={styles.cancelLink}>
            Cancel
          </a>
        </div>
      </form>
    </div>
  );
}