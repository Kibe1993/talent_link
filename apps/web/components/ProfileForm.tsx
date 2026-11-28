"use client";

import { useActionState } from "react";
import { saveProfile, type ActionState } from "@/lib/marketplace/actions";
import { availabilities } from "@/lib/marketplace/types";
import { counties, qualifications, rateLabels } from "@/lib/marketplace/catalog";
import type { Profile } from "@/lib/marketplace/types";
import { t } from "@/lib/messages";
import { CategoryFields } from "./CategoryFields";
import styles from "./forms.module.css";

const initial: ActionState = { error: "" };

export function ProfileForm({ profile, name, email }: { profile: Profile | null; name: string; email: string }) {
  const [state, action, pending] = useActionState(saveProfile, initial);

  return (
    <form className={styles.form} action={action}>
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <div className={styles.grid}>
        <label>
          {t("profile.name")}
          <input name="name" defaultValue={profile?.name ?? name} required />
        </label>
        <label>
          {t("profile.headline")}
          <input name="headline" defaultValue={profile?.headline ?? ""} maxLength={140} required />
        </label>
        <CategoryFields category={profile?.category} field={profile?.field} />
        <label>
          {t("profile.qualification")}
          <select name="qualification" defaultValue={profile?.qualification ?? qualifications[2]}>
            {qualifications.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          {t("profile.county")}
          <select name="county" defaultValue={profile?.county ?? "Nairobi"}>
            {counties.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          {t("profile.years")}
          <input name="years" type="number" min={0} max={60} defaultValue={profile?.years ?? 1} required />
        </label>
        <label>
          {t("profile.availability")}
          <select name="availability" defaultValue={profile?.availability ?? "full-time"}>
            {availabilities.map((item) => <option key={item} value={item}>{t(`profile.availabilityOptions.${item}`)}</option>)}
          </select>
        </label>
        <label>
          {t("profile.rate")}
          <select name="rateLabel" defaultValue={profile?.rateLabel ?? "Ksh 20+"}>
            {rateLabels.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          {t("profile.phone")}
          <input name="phone" defaultValue={profile?.phone ?? ""} autoComplete="tel" required />
        </label>
        <label>
          {t("profile.email")}
          <input name="email" type="email" defaultValue={profile?.email ?? email} required />
        </label>
      </div>
      <label>
        {t("profile.skills")}
        <input name="skills" defaultValue={profile?.skills.join(", ") ?? ""} />
        <span className={styles.hint}>{t("profile.skillsHint")}</span>
      </label>
      <label>
        {t("profile.bio")}
        <textarea name="bio" defaultValue={profile?.bio ?? ""} maxLength={2000} required />
        <span className={styles.hint}>{t("profile.bioHint")}</span>
      </label>
      <div className={styles.grid}>
        <label>
          {t("profile.photo")}
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
          <span className={styles.hint}>{profile?.photoFile ? t("profile.currentPhoto") : t("profile.photoHint")}</span>
        </label>
        <label>
          {t("profile.resume")}
          <input name="resume" type="file" accept="application/pdf" />
          <span className={styles.hint}>{profile?.resumeFile ? t("profile.currentResume") : t("profile.resumeHint")}</span>
        </label>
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
