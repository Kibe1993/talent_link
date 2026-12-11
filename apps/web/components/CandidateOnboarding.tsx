"use client";

import { useState, useTransition, useRef, useMemo } from "react";
import { completeCandidateOnboarding, saveCandidateDraft, type ActionState } from "@/lib/marketplace/actions";
import { categories, counties, fieldsFor, qualifications, rateLabels } from "@/lib/marketplace/catalog";
import { emptyCandidateDetails } from "@/lib/marketplace/onboarding";
import type { CandidateDetails, ExperienceRecord, SkillLevel } from "@/lib/marketplace/types";
import { Stepper, type Step, type StepStatus } from "@/components/ui/stepper";
import styles from "./CandidateOnboarding.module.css";

const stepLabels = [
  "Personal profile",
  "Professional classification",
  "Experience & qualifications",
  "Availability & preferences",
  "Documents & portfolio",
  "Video introductions",
  "Social profiles",
  "Review & publish",
];

const initial: ActionState = { error: "" };
const levels: SkillLevel[] = ["", "beginner", "intermediate", "advanced", "expert"];
const guidedQuestions = [
  "Do you consider yourself creative? Why?",
  "What are your key strengths?",
  "How would your strengths benefit an employer?",
];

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
  const [state, setState] = useState<ActionState>({ error: "" });
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState<CandidateDetails>(draft ?? emptyCandidateDetails());
  const [skill, setSkill] = useState("");
  const [notice, setNotice] = useState("");
  const [category, setCategory] = useState<string>(categories[0].id);
  const formRef = useRef<HTMLFormElement>(null);

  const stepperSteps: Step[] = stepLabels.map((label, index) => {
    const status: StepStatus = index < step ? "complete" : index === step ? "current" : "upcoming";
    return { label, status };
  });

  const skipEmploymentHistory = category === "artisans" || category === "informal";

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

  function next() {
    if (step < stepLabels.length - 1) {
      setStep(step + 1);
      setNotice("");
    }
  }

  function back() {
    if (step > 0) {
      setStep(step - 1);
      setNotice("");
    }
  }

  function goTo(target: number) {
    setStep(target);
    setNotice("");
  }

  function handlePublish() {
    if (!formRef.current) return;
    const formData = new FormData(formRef.current);
    startTransition(async () => {
      const result = await completeCandidateOnboarding(state, formData);
      if (result.error) {
        setState(result);
      }
    });
  }

  const detailsJson = useMemo(() => JSON.stringify(details), [details]);

  return (
    <form
      ref={formRef}
      className={styles.wrap}
      onSubmit={(e) => e.preventDefault()}
    >
      <input type="hidden" name="details" value={detailsJson} />
      <Stepper steps={stepperSteps} current={step} />
      {state.error ? <p className={styles.error}>{state.error}</p> : null}
      {notice ? <p className={styles.notice}>{notice}</p> : null}
      <div className={styles.panel}>
        {step === 0 ? <PersonalStep name={name} email={email} headline={headline} phone={phone} bio={bio} details={details} patch={patch} /> : null}
        {step === 1 ? <ClassificationStep years={years} details={details} patch={patch} category={category} setCategory={setCategory} /> : null}
        {step === 2 ? <ExperienceStep details={details} patch={patch} skipEmploymentHistory={skipEmploymentHistory} /> : null}
        {step === 3 ? <PreferencesStep details={details} patch={patch} skill={skill} setSkill={setSkill} /> : null}
        {step === 4 ? <DocumentsStep /> : null}
        {step === 5 ? <VideoStep /> : null}
        {step === 6 ? <SocialStep details={details} patch={patch} /> : null}
        {step === 7 ? <ReviewStep details={details} name={name} headline={headline} goTo={goTo} pending={pending} onPublish={handlePublish} /> : null}
      </div>
      {step < 7 ? (
        <div className={styles.actions}>
          {step > 0 ? (
            <button className={styles.secondary} type="button" onClick={back}>Back</button>
          ) : null}
          <button className={styles.secondary} type="button" onClick={(event) => saveDraft(event.currentTarget.form!)}>Save progress</button>
          <button type="button" onClick={next}>Continue</button>
        </div>
      ) : null}
    </form>
  );
}

function PersonalStep({ name, email, headline, phone, bio, details, patch }: {
  name: string;
  email: string;
  headline: string;
  phone: string;
  bio: string;
  details: CandidateDetails;
  patch: (partial: Partial<CandidateDetails>) => void;
}) {
  return (
    <div className={styles.grid}>
      <label>Full name<input name="name" defaultValue={name} required /></label>
      <label>Professional headline<input name="headline" defaultValue={headline} required maxLength={140} /></label>
      <label>Email<input name="email" type="email" defaultValue={email} required /></label>
      <label>Phone<input name="phone" defaultValue={phone} required /></label>
      <label>County<select name="county" defaultValue="Nairobi">{counties.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Town or city<input value={details.town} onChange={(event) => patch({ town: event.target.value })} /></label>
      <label className={styles.full}>Professional summary<textarea name="bio" defaultValue={bio} required minLength={20} /></label>
    </div>
  );
}

function ClassificationStep({ years, details, patch, category, setCategory }: {
  years: number;
  details: CandidateDetails;
  patch: (partial: Partial<CandidateDetails>) => void;
  category: string;
  setCategory: (value: string) => void;
}) {
  const fields = fieldsFor(category);
  return (
    <div className={styles.grid}>
      <label>Category<select name="category" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <label>Field<select name="field" key={category} defaultValue={fields[0]?.name}>{fields.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label>
      <label>Qualification<select name="qualification" defaultValue={qualifications[2]}>{qualifications.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Years of experience<input name="years" type="number" min={0} max={60} defaultValue={years} required /></label>
      <label>Rate band<select name="rateLabel" defaultValue={rateLabels[1]}>{rateLabels.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Current or most recent title<input value={details.jobTitle} onChange={(event) => patch({ jobTitle: event.target.value })} /></label>
      <label>Industry<input value={details.industry} onChange={(event) => patch({ industry: event.target.value })} /></label>
      <label>Specialization<input value={details.specialization} onChange={(event) => patch({ specialization: event.target.value })} /></label>
      <label className={styles.full}>Preferred locations (comma-separated)<input value={details.preferredLocations.join(", ")} onChange={(event) => patch({ preferredLocations: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} /></label>
    </div>
  );
}

function ExperienceStep({ details, patch, skipEmploymentHistory }: {
  details: CandidateDetails;
  patch: (partial: Partial<CandidateDetails>) => void;
  skipEmploymentHistory: boolean;
}) {
  return (
    <>
      {skipEmploymentHistory ? (
        <p className={styles.notice}>Employment history is optional for your category. You can skip this section or add it if you have relevant experience.</p>
      ) : null}
      {!skipEmploymentHistory ? (
        <>
          <h3 className={styles.stepTitle}>Employment history</h3>
          {details.experience.map((job, index) => (
            <JobRow key={index} job={job} onChange={(next) => patch({ experience: details.experience.map((item, itemIndex) => (itemIndex === index ? next : item)) })} />
          ))}
          <button className={styles.add} type="button" onClick={() => patch({ experience: [...details.experience, { title: "", employer: "", employmentType: "full-time", start: "", end: "", current: false, responsibilities: "", achievements: "" }] })}>Add a job</button>
        </>
      ) : null}
      <h3 className={styles.stepTitle}>Education</h3>
      {details.education.map((item, index) => (
        <div className={styles.row} key={index}>
          <label>Institution<input value={item.institution} onChange={(event) => patch({ education: details.education.map((entry, entryIndex) => (entryIndex === index ? { ...entry, institution: event.target.value } : entry)) })} /></label>
          <label>Qualification<input value={item.qualification} onChange={(event) => patch({ education: details.education.map((entry, entryIndex) => (entryIndex === index ? { ...entry, qualification: event.target.value } : entry)) })} /></label>
          <label>Field of study<input value={item.field} onChange={(event) => patch({ education: details.education.map((entry, entryIndex) => (entryIndex === index ? { ...entry, field: event.target.value } : entry)) })} /></label>
          <label>Start year<input value={item.startYear} onChange={(event) => patch({ education: details.education.map((entry, entryIndex) => (entryIndex === index ? { ...entry, startYear: event.target.value } : entry)) })} /></label>
          <label>Completion year<input value={item.endYear} onChange={(event) => patch({ education: details.education.map((entry, entryIndex) => (entryIndex === index ? { ...entry, endYear: event.target.value } : entry)) })} /></label>
        </div>
      ))}
      <button className={styles.add} type="button" onClick={() => patch({ education: [...details.education, { institution: "", qualification: "", field: "", startYear: "", endYear: "", current: false }] })}>Add education</button>
      <h3 className={styles.stepTitle}>Certifications</h3>
      {details.certifications.map((item, index) => (
        <div className={styles.row} key={index}>
          <label>Credential<input value={item.name} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, name: event.target.value } : entry)) })} /></label>
          <label>Issuer<input value={item.issuer} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, issuer: event.target.value } : entry)) })} /></label>
          <label>Issued<input placeholder="2024-06" value={item.issued} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, issued: event.target.value } : entry)) })} /></label>
          <label>Verification URL<input value={item.url} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, url: event.target.value } : entry)) })} /></label>
        </div>
      ))}
      <button className={styles.add} type="button" onClick={() => patch({ certifications: [...details.certifications, { name: "", issuer: "", issued: "", expires: "", url: "" }] })}>Add a credential</button>
    </>
  );
}

function PreferencesStep({ details, patch, skill, setSkill }: {
  details: CandidateDetails;
  patch: (partial: Partial<CandidateDetails>) => void;
  skill: string;
  setSkill: (value: string) => void;
}) {
  return (
    <>
      <h3 className={styles.stepTitle}>Skills</h3>
      <div className={styles.row}>
        <label>Add a skill<input value={skill} onChange={(event) => setSkill(event.target.value)} /></label>
        <button className={styles.add} type="button" onClick={() => {
          const label = skill.trim();
          if (!label) return;
          patch({ skillRecords: [...details.skillRecords, { label, normalized: label.toLowerCase(), category: "", level: "", years: null, taxonomyId: null }] });
          setSkill("");
        }}>Add skill</button>
      </div>
      <div className={styles.chips}>
        {details.skillRecords.map((item) => (
          <button key={item.normalized} type="button" onClick={() => patch({ skillRecords: details.skillRecords.filter((skillItem) => skillItem.normalized !== item.normalized) })}>{item.label} ×</button>
        ))}
      </div>
      {details.skillRecords.length > 0 ? (
        <label>Skill level for the last skill
          <select value={details.skillRecords.at(-1)?.level ?? ""} onChange={(event) => {
            const level = event.target.value as SkillLevel;
            patch({ skillRecords: details.skillRecords.map((item, index) => (index === details.skillRecords.length - 1 ? { ...item, level } : item)) });
          }}>{levels.map((level) => <option key={level || "unset"} value={level}>{level || "Not specified"}</option>)}</select>
        </label>
      ) : null}
      <h3 className={styles.stepTitle}>Work preferences</h3>
      <div className={styles.grid}>
        <label>Work arrangement<select value={details.preferences.arrangement} onChange={(event) => patch({ preferences: { ...details.preferences, arrangement: event.target.value as CandidateDetails["preferences"]["arrangement"] } })}><option value="">Not specified</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option></select></label>
        <label>Availability<input value={details.preferences.availability} onChange={(event) => patch({ preferences: { ...details.preferences, availability: event.target.value } })} /></label>
        <label>Desired employment types<input value={details.preferences.employmentTypes.join(", ")} placeholder="full-time, contract" onChange={(event) => patch({ preferences: { ...details.preferences, employmentTypes: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) as CandidateDetails["preferences"]["employmentTypes"] } })} /></label>
        <label>Expected salary or rate<input value={details.preferences.salaryAmount} onChange={(event) => patch({ preferences: { ...details.preferences, salaryAmount: event.target.value } })} /></label>
        <label>Currency<select value={details.preferences.currency} onChange={(event) => patch({ preferences: { ...details.preferences, currency: event.target.value === "USD" ? "USD" : "KES" } })}><option value="KES">KES</option><option value="USD">USD</option></select></label>
        <label>Salary mode<select value={details.preferences.salaryMode} onChange={(event) => patch({ preferences: { ...details.preferences, salaryMode: event.target.value as CandidateDetails["preferences"]["salaryMode"] } })}><option value="">Not specified</option><option value="negotiable">Negotiable</option><option value="fixed">Fixed</option></select></label>
      </div>
    </>
  );
}

function DocumentsStep() {
  return (
    <>
      <p className={styles.notice}>Your phone, email, and resume stay private. Name, headline, skills, and work history can be shown in search.</p>
      <div className={styles.grid}>
        <label>Profile photo<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
        <label>Resume PDF<input name="resume" type="file" accept="application/pdf" /></label>
      </div>
      <p className={styles.notice}>National ID upload will be available when the verification workflow is enabled. Your national ID is never shown to employers.</p>
    </>
  );
}

function VideoStep() {
  return (
    <>
      <h3 className={styles.stepTitle}>Video introductions</h3>
      <p className={styles.notice}>Video introductions are coming soon. You&apos;ll be able to record a general introduction and a guided introduction with structured questions.</p>
      <h4 className={styles.subTitle}>Guided questions (coming soon)</h4>
      <ol className={styles.questionList}>
        {guidedQuestions.map((question) => <li key={question}>{question}</li>)}
      </ol>
      <p className={styles.notice}>Language requirements will be determined by your education level: diploma and above → English required; below diploma → English or Kiswahili accepted.</p>
    </>
  );
}

function SocialStep({ details, patch }: {
  details: CandidateDetails;
  patch: (partial: Partial<CandidateDetails>) => void;
}) {
  return (
    <>
      <h3 className={styles.stepTitle}>Social profiles</h3>
      <p className={styles.notice}>Add links to your professional profiles. All links must start with https://</p>
      <div className={styles.grid}>
        <label>LinkedIn<input value={details.socialProfiles.linkedin} placeholder="https://linkedin.com/in/..." onChange={(event) => patch({ socialProfiles: { ...details.socialProfiles, linkedin: event.target.value } })} /></label>
        <label>GitHub<input value={details.socialProfiles.github} placeholder="https://github.com/..." onChange={(event) => patch({ socialProfiles: { ...details.socialProfiles, github: event.target.value } })} /></label>
        <label>Portfolio website<input value={details.socialProfiles.portfolio} placeholder="https://..." onChange={(event) => patch({ socialProfiles: { ...details.socialProfiles, portfolio: event.target.value } })} /></label>
        <label>Twitter / X<input value={details.socialProfiles.twitter} placeholder="https://twitter.com/..." onChange={(event) => patch({ socialProfiles: { ...details.socialProfiles, twitter: event.target.value } })} /></label>
        <label className={styles.full}>Other profile<input value={details.socialProfiles.other} placeholder="https://..." onChange={(event) => patch({ socialProfiles: { ...details.socialProfiles, other: event.target.value } })} /></label>
      </div>
      <p className={styles.notice}>These links are visible to employers who have unlocked your profile. Public visitors see only your name, headline, and skills.</p>
    </>
  );
}

function ReviewStep({ details, name, headline, goTo, pending, onPublish }: {
  details: CandidateDetails;
  name: string;
  headline: string;
  goTo: (step: number) => void;
  pending: boolean;
  onPublish: () => void;
}) {
  return (
    <>
      <h3 className={styles.stepTitle}>Review your profile</h3>
      <p className={styles.notice}>Check your information below. Click any section to edit it before publishing.</p>
      <div className={styles.reviewGrid}>
        <button type="button" className={styles.reviewCard} onClick={() => goTo(0)}>
          <h4>Personal profile</h4>
          <p>{name} — {headline}</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => goTo(1)}>
          <h4>Professional classification</h4>
          <p>{details.jobTitle || "Not set"} · {details.industry || "Not set"}</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => goTo(2)}>
          <h4>Experience & qualifications</h4>
          <p>{details.experience.length} jobs · {details.education.length} education · {details.certifications.length} certifications</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => goTo(3)}>
          <h4>Skills & preferences</h4>
          <p>{details.skillRecords.length} skills · {details.preferences.arrangement || "No arrangement set"}</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => goTo(4)}>
          <h4>Documents</h4>
          <p>Photo and resume upload</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => goTo(5)}>
          <h4>Video introductions</h4>
          <p>Coming soon</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => goTo(6)}>
          <h4>Social profiles</h4>
          <p>{Object.values(details.socialProfiles).filter(Boolean).length} links added</p>
          <span className={styles.editLink}>Edit</span>
        </button>
      </div>
      <div className={styles.publishSection}>
        <p className={styles.notice}>Publishing makes your profile visible to employers searching for talent. You can hide it at any time from your dashboard.</p>
        <button type="button" className={styles.publishButton} disabled={pending} onClick={onPublish}>{pending ? "Publishing..." : "Publish profile"}</button>
      </div>
    </>
  );
}

function JobRow({ job, onChange }: { job: ExperienceRecord; onChange: (job: ExperienceRecord) => void }) {
  return (
    <div className={styles.row}>
      <label>Job title<input value={job.title} onChange={(event) => onChange({ ...job, title: event.target.value })} /></label>
      <label>Employer<input value={job.employer} onChange={(event) => onChange({ ...job, employer: event.target.value })} /></label>
      <label>Type<select value={job.employmentType} onChange={(event) => onChange({ ...job, employmentType: event.target.value })}>{["full-time", "part-time", "contract", "temporary", "internship"].map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Start month<input placeholder="2022-01" value={job.start} onChange={(event) => onChange({ ...job, start: event.target.value })} /></label>
      <label>End month<input placeholder="2024-06" value={job.end} onChange={(event) => onChange({ ...job, end: event.target.value })} /></label>
      <label>Currently working<input type="checkbox" checked={job.current} onChange={(event) => onChange({ ...job, current: event.target.checked, end: event.target.checked ? "" : job.end })} /></label>
      <label className={styles.full}>Responsibilities<input value={job.responsibilities} onChange={(event) => onChange({ ...job, responsibilities: event.target.value })} /></label>
    </div>
  );
}
