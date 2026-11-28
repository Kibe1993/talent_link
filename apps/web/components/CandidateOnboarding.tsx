"use client";

import { useState } from "react";
import { useActionState } from "react";
import { completeCandidateOnboarding, saveCandidateDraft, type ActionState } from "@/lib/marketplace/actions";
import { counties, qualifications, rateLabels } from "@/lib/marketplace/catalog";
import { emptyCandidateDetails } from "@/lib/marketplace/onboarding";
import type { CandidateDetails, ExperienceRecord, SkillLevel } from "@/lib/marketplace/types";
import { CategoryFields } from "./CategoryFields";
import styles from "./CandidateOnboarding.module.css";

const steps = ["Contact", "Work history", "Skills", "Documents"];
const initial: ActionState = { error: "" };
const levels: SkillLevel[] = ["", "beginner", "intermediate", "advanced", "expert"];

export function CandidateOnboarding({
  name,
  email,
  draft,
  headline = "",
  phone = "",
  bio = "",
  years = 1,
}: {
  name: string;
  email: string;
  draft: CandidateDetails | null;
  headline?: string;
  phone?: string;
  bio?: string;
  years?: number;
}) {
  const [state, action, pending] = useActionState(completeCandidateOnboarding, initial);
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState<CandidateDetails>(draft ?? emptyCandidateDetails());
  const [skill, setSkill] = useState("");
  const [notice, setNotice] = useState("");

  function patch(partial: Partial<CandidateDetails>) {
    setDetails((current) => ({ ...current, ...partial }));
  }

  async function saveDraft(form: HTMLFormElement) {
    const data = new FormData(form);
    data.set("details", JSON.stringify(details));
    const saved = await saveCandidateDraft(data);
    setNotice(saved.notice ?? "");
    if (saved.error) {
      setNotice(saved.error);
    }
  }

  return (
    <form className={styles.wrap} action={action}>
      <input type="hidden" name="details" value={JSON.stringify(details)} />
      <ol className={styles.progress}>
        {steps.map((label, index) => (
          <li key={label}>
            <button className={index === step ? styles.current : undefined} type="button" onClick={() => setStep(index)}>
              {index + 1}. {label}
            </button>
          </li>
        ))}
      </ol>
      {state.error ? <p className={styles.error}>{state.error}</p> : null}
      {notice ? <p className={styles.notice}>{notice}</p> : null}
      <div className={styles.panel}>
        {step === 0 ? (
          <div className={styles.grid}>
            <label>
              Full name
              <input name="name" defaultValue={name} required />
            </label>
            <label>
              Professional headline
              <input name="headline" defaultValue={headline} required maxLength={140} />
            </label>
            <label>
              Email
              <input name="email" type="email" defaultValue={email} required />
            </label>
            <label>
              Phone
              <input name="phone" defaultValue={phone} required />
            </label>
            <label>
              County
              <select name="county" defaultValue="Nairobi">
                {counties.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Town or city
              <input value={details.town} onChange={(event) => patch({ town: event.target.value })} />
            </label>
            <CategoryFields />
            <label>
              Qualification
              <select name="qualification" defaultValue={qualifications[2]}>
                {qualifications.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Years of experience
              <input name="years" type="number" min={0} max={60} defaultValue={years} required />
            </label>
            <label>
              Rate band
              <select name="rateLabel" defaultValue={rateLabels[1]}>
                {rateLabels.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Current or most recent title
              <input value={details.jobTitle} onChange={(event) => patch({ jobTitle: event.target.value })} />
            </label>
            <label>
              Industry
              <input value={details.industry} onChange={(event) => patch({ industry: event.target.value })} />
            </label>
            <label>
              Specialization
              <input value={details.specialization} onChange={(event) => patch({ specialization: event.target.value })} />
            </label>
            <label>
              Preferred locations
              <input
                value={details.preferredLocations.join(", ")}
                onChange={(event) => patch({ preferredLocations: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })}
              />
            </label>
            <label>
              Professional summary
              <textarea name="bio" defaultValue={bio} required minLength={20} />
            </label>
          </div>
        ) : null}
        {step === 1 ? (
          <>
            {details.experience.map((job, index) => (
              <JobRow key={index} job={job} onChange={(next) => patch({ experience: details.experience.map((item, itemIndex) => (itemIndex === index ? next : item)) })} />
            ))}
            <button
              className={styles.add}
              type="button"
              onClick={() =>
                patch({
                  experience: [...details.experience, { title: "", employer: "", employmentType: "full-time", start: "", end: "", current: false, responsibilities: "", achievements: "" }],
                })
              }
            >
              Add a job
            </button>
            {details.education.map((item, index) => (
              <div className={styles.row} key={index}>
                <label>
                  Institution
                  <input value={item.institution} onChange={(event) => updateEducation(index, { institution: event.target.value })} />
                </label>
                <label>
                  Qualification
                  <input value={item.qualification} onChange={(event) => updateEducation(index, { qualification: event.target.value })} />
                </label>
                <label>
                  Field of study
                  <input value={item.field} onChange={(event) => updateEducation(index, { field: event.target.value })} />
                </label>
                <label>
                  Start year
                  <input value={item.startYear} onChange={(event) => updateEducation(index, { startYear: event.target.value })} />
                </label>
                <label>
                  Completion year
                  <input value={item.endYear} onChange={(event) => updateEducation(index, { endYear: event.target.value })} />
                </label>
              </div>
            ))}
            <button
              className={styles.add}
              type="button"
              onClick={() => patch({ education: [...details.education, { institution: "", qualification: "", field: "", startYear: "", endYear: "", current: false }] })}
            >
              Add education
            </button>
          </>
        ) : null}
        {step === 2 ? (
          <>
            <div className={styles.row}>
              <label>
                Add a skill
                <input value={skill} onChange={(event) => setSkill(event.target.value)} />
              </label>
              <button
                className={styles.add}
                type="button"
                onClick={() => {
                  const label = skill.trim();
                  if (!label) {
                    return;
                  }
                  patch({ skillRecords: [...details.skillRecords, { label, normalized: label.toLowerCase(), category: "", level: "", years: null, taxonomyId: null }] });
                  setSkill("");
                }}
              >
                Add skill
              </button>
            </div>
            <div className={styles.chips}>
              {details.skillRecords.map((item) => (
                <button key={item.normalized} type="button" onClick={() => patch({ skillRecords: details.skillRecords.filter((skillItem) => skillItem.normalized !== item.normalized) })}>
                  {item.label} ×
                </button>
              ))}
            </div>
            <label>
              Skill level for the last skill
              <select
                value={details.skillRecords.at(-1)?.level ?? ""}
                onChange={(event) => {
                  const level = event.target.value as SkillLevel;
                  patch({
                    skillRecords: details.skillRecords.map((item, index) => (index === details.skillRecords.length - 1 ? { ...item, level } : item)),
                  });
                }}
              >
                {levels.map((level) => (
                  <option key={level || "unset"} value={level}>
                    {level || "Not specified"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Work arrangement
              <select value={details.preferences.arrangement} onChange={(event) => patch({ preferences: { ...details.preferences, arrangement: event.target.value as CandidateDetails["preferences"]["arrangement"] } })}>
                <option value="">Not specified</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On-site</option>
              </select>
            </label>
            <label>
              Availability
              <input value={details.preferences.availability} onChange={(event) => patch({ preferences: { ...details.preferences, availability: event.target.value } })} />
            </label>
            <label>
              Desired employment types
              <input
                value={details.preferences.employmentTypes.join(", ")}
                placeholder="full-time, contract"
                onChange={(event) => patch({ preferences: { ...details.preferences, employmentTypes: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) as CandidateDetails["preferences"]["employmentTypes"] } })}
              />
            </label>
            <label>
              Expected salary or rate
              <input value={details.preferences.salaryAmount} onChange={(event) => patch({ preferences: { ...details.preferences, salaryAmount: event.target.value } })} />
            </label>
            <label>
              Currency
              <select value={details.preferences.currency} onChange={(event) => patch({ preferences: { ...details.preferences, currency: event.target.value === "USD" ? "USD" : "KES" } })}>
                <option value="KES">KES</option>
                <option value="USD">USD</option>
              </select>
            </label>
            <label>
              Salary
              <select value={details.preferences.salaryMode} onChange={(event) => patch({ preferences: { ...details.preferences, salaryMode: event.target.value as CandidateDetails["preferences"]["salaryMode"] } })}>
                <option value="">Not specified</option>
                <option value="negotiable">Negotiable</option>
                <option value="fixed">Fixed</option>
              </select>
            </label>
            {details.certifications.map((item, index) => (
              <div className={styles.row} key={index}>
                <label>
                  Credential
                  <input value={item.name} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, name: event.target.value } : entry)) })} />
                </label>
                <label>
                  Issuer
                  <input value={item.issuer} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, issuer: event.target.value } : entry)) })} />
                </label>
                <label>
                  Issued
                  <input placeholder="2024-06" value={item.issued} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, issued: event.target.value } : entry)) })} />
                </label>
                <label>
                  Verification URL
                  <input value={item.url} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, url: event.target.value } : entry)) })} />
                </label>
              </div>
            ))}
            <button className={styles.add} type="button" onClick={() => patch({ certifications: [...details.certifications, { name: "", issuer: "", issued: "", expires: "", url: "" }] })}>
              Add a credential
            </button>
          </>
        ) : null}
        {step === 3 ? (
          <>
            <p>Your phone, email, and resume stay private. Name, headline, skills, and work history can be shown in search.</p>
            <label>
              Profile photo
              <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
            </label>
            <label>
              Resume PDF
              <input name="resume" type="file" accept="application/pdf" />
            </label>
          </>
        ) : null}
      </div>
      <div className={styles.actions}>
        {step > 0 ? (
          <button className={styles.secondary} type="button" onClick={() => setStep(step - 1)}>
            Back
          </button>
        ) : null}
        <button className={styles.secondary} type="button" onClick={(event) => saveDraft(event.currentTarget.form!)}>
          Save progress
        </button>
        {step < steps.length - 1 ? (
          <button type="button" onClick={() => setStep(step + 1)}>
            Continue
          </button>
        ) : (
          <button type="submit" disabled={pending}>
            {pending ? "Saving" : "Finish profile"}
          </button>
        )}
      </div>
    </form>
  );

  function updateEducation(index: number, partial: Partial<(typeof details.education)[number]>) {
    patch({ education: details.education.map((item, itemIndex) => (itemIndex === index ? { ...item, ...partial } : item)) });
  }
}

function JobRow({ job, onChange }: { job: ExperienceRecord; onChange: (job: ExperienceRecord) => void }) {
  return (
    <div className={styles.row}>
      <label>
        Job title
        <input value={job.title} onChange={(event) => onChange({ ...job, title: event.target.value })} />
      </label>
      <label>
        Employer
        <input value={job.employer} onChange={(event) => onChange({ ...job, employer: event.target.value })} />
      </label>
      <label>
        Type
        <select value={job.employmentType} onChange={(event) => onChange({ ...job, employmentType: event.target.value })}>
          {["full-time", "part-time", "contract", "temporary", "internship"].map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label>
        Start month
        <input placeholder="2022-01" value={job.start} onChange={(event) => onChange({ ...job, start: event.target.value })} />
      </label>
      <label>
        End month
        <input placeholder="2024-06" value={job.end} onChange={(event) => onChange({ ...job, end: event.target.value })} />
      </label>
      <label>
        Currently working
        <input type="checkbox" checked={job.current} onChange={(event) => onChange({ ...job, current: event.target.checked, end: event.target.checked ? "" : job.end })} />
      </label>
      <label>
        Responsibilities
        <input value={job.responsibilities} onChange={(event) => onChange({ ...job, responsibilities: event.target.value })} />
      </label>
    </div>
  );
}
