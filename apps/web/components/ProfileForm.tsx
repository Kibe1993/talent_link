"use client";

import { useActionState, useRef, useState } from "react";
import { saveProfile, type ActionState } from "@/lib/marketplace/actions";
import { availabilities } from "@/lib/marketplace/types";
import { counties, qualifications, rateLabels } from "@/lib/marketplace/catalog";
import type { Profile } from "@/lib/marketplace/types";
import { t } from "@/lib/messages";
import { CategoryFields } from "./CategoryFields";
import { RequiredLabel } from "./ui/required-label";
import { FileList, type FileEntry } from "./ui/file-list";
import styles from "./forms.module.css";

const initial: ActionState = { error: "" };

export function ProfileForm({ profile, name, email }: { profile: Profile | null; name: string; email: string }) {
  const [photoEntries, setPhotoEntries] = useState<FileEntry[]>([]);
  const [resumeEntries, setResumeEntries] = useState<FileEntry[]>([]);
  const photoRef = useRef<FileEntry[]>([]);
  const resumeRef = useRef<FileEntry[]>([]);

  function handlePhotoChange(entries: FileEntry[]) {
    photoRef.current = entries;
    setPhotoEntries(entries);
  }

  function handleResumeChange(entries: FileEntry[]) {
    resumeRef.current = entries;
    setResumeEntries(entries);
  }

  async function wrappedAction(prev: ActionState, formData: FormData): Promise<ActionState> {
    const photoFile = photoRef.current.find((e) => !e.error)?.file;
    const resumeFile = resumeRef.current.find((e) => !e.error)?.file;
    if (photoFile) formData.set("photo", photoFile);
    if (resumeFile) formData.set("resume", resumeFile);
    return saveProfile(prev, formData);
  }

  const [state, action, pending] = useActionState(wrappedAction, initial);

  return (
    <form className={styles.form} action={action}>
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <div className={styles.grid}>
        <div>
          <RequiredLabel label={t("profile.name")} required />
          <input name="name" defaultValue={profile?.name ?? name} required />
        </div>
        <div>
          <RequiredLabel label={t("profile.headline")} required />
          <input name="headline" defaultValue={profile?.headline ?? ""} maxLength={140} required />
        </div>
        <CategoryFields category={profile?.category} field={profile?.field} />
        <div>
          <RequiredLabel label={t("profile.qualification")} />
          <select name="qualification" defaultValue={profile?.qualification ?? qualifications[2]}>
            {qualifications.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <div>
          <RequiredLabel label={t("profile.county")} />
          <select name="county" defaultValue={profile?.county ?? "Nairobi"}>
            {counties.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <div>
          <RequiredLabel label={t("profile.years")} required />
          <input name="years" type="number" min={0} max={60} defaultValue={profile?.years ?? 1} required />
        </div>
        <div>
          <RequiredLabel label={t("profile.availability")} />
          <select name="availability" defaultValue={profile?.availability ?? "full-time"}>
            {availabilities.map((item) => <option key={item} value={item}>{t(`profile.availabilityOptions.${item}`)}</option>)}
          </select>
        </div>
        <div>
          <RequiredLabel label={t("profile.rate")} />
          <select name="rateLabel" defaultValue={profile?.rateLabel ?? "Ksh 20+"}>
            {rateLabels.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <div>
          <RequiredLabel label={t("profile.phone")} required />
          <input name="phone" defaultValue={profile?.phone ?? ""} autoComplete="tel" required />
        </div>
        <div>
          <RequiredLabel label={t("profile.email")} required />
          <input name="email" type="email" defaultValue={profile?.email ?? email} required />
        </div>
      </div>
      <div>
        <RequiredLabel label={t("profile.skills")} />
        <input name="skills" defaultValue={profile?.skills.join(", ") ?? ""} />
        <span className={styles.hint}>{t("profile.skillsHint")}</span>
      </div>
      <div>
        <RequiredLabel label={t("profile.bio")} required />
        <textarea name="bio" defaultValue={profile?.bio ?? ""} maxLength={2000} required />
        <span className={styles.hint}>{t("profile.bioHint")}</span>
      </div>
      <div className={styles.grid}>
        <div>
          <FileList label={t("profile.photo")} accept="image/jpeg,image/png,image/webp" maxBytes={2_000_000} maxFiles={1} entries={photoEntries} onChange={handlePhotoChange} />
          <span className={styles.hint}>{profile?.photoFile ? t("profile.currentPhoto") : t("profile.photoHint")}</span>
        </div>
        <div>
          <FileList label={t("profile.resume")} accept="application/pdf" maxBytes={5_000_000} maxFiles={1} entries={resumeEntries} onChange={handleResumeChange} />
          <span className={styles.hint}>{profile?.resumeFile ? t("profile.currentResume") : t("profile.resumeHint")}</span>
        </div>
      </div>
      {profile?.photoFile ? <label className={styles.checkbox}><input name="removePhoto" type="checkbox" value="true" /><span>{t("profile.removePhoto")}</span></label> : null}
      {profile?.resumeFile ? <label className={styles.checkbox}><input name="removeResume" type="checkbox" value="true" /><span>{t("profile.removeResume")}</span></label> : null}
      <label className={styles.checkbox}>
        <input name="visible" type="checkbox" value="true" defaultChecked={profile?.visible ?? true} />
        <span>{t("profile.visible")}</span>
      </label>
      <button className={styles.submit} type="submit" disabled={pending}>
        {pending ? t("auth.working") : t("profile.save")}
      </button>
    </form>
  );
}
