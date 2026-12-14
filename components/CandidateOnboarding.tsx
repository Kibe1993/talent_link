"use client";

import { useState, useTransition, useRef, useMemo, useEffect } from "react";
import { initiateCandidatePublication, saveCandidateDraft, type ActionState } from "@/lib/marketplace/actions";
import { categories, counties, fieldsFor, qualifications, rateLabels } from "@/lib/marketplace/catalog";
import { emptyCandidateDetails, emptyPersonal } from "@/lib/marketplace/onboarding";
import { availabilities } from "@/lib/marketplace/types";
import type { CandidateDetails, CandidatePersonal, ExperienceRecord, SkillLevel } from "@/lib/marketplace/types";
import { Stepper, type Step, type StepStatus } from "@/components/ui/stepper";
import { LocationInput } from "@/components/ui/location-input";
import { FileList, type FileEntry } from "@/components/ui/file-list";
import { RequiredLabel } from "@/components/ui/required-label";
import { VideoUploader, type CandidateVideoRow, type VideoKind, type VideoLanguage } from "@/components/ui/video-uploader";
import { PaymentProviderSelect, type PaymentProvider } from "@/components/ui/payment-provider-select";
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

function validateStep(step: number, details: CandidateDetails, videoCount: number): string[] {
  const errors: string[] = [];
  const p = details.personal;
  if (step === 0) {
    if (!p.name.trim()) errors.push("Full name is required.");
    if (!p.headline.trim()) errors.push("Professional headline is required.");
    if (!p.email.trim()) errors.push("Email is required.");
    if (!p.phone.trim()) errors.push("Phone is required.");
    if (p.bio.trim().length < 20) errors.push("Professional summary must be at least 20 characters.");
  }
  if (step === 1) {
    if (!p.years || Number.isNaN(Number(p.years))) errors.push("Years of experience is required.");
  }
  if (step === 5) {
    if (videoCount < 1) errors.push("At least one video introduction is required.");
  }
  return errors;
}

export function CandidateOnboarding({
  name,
  email,
  draft,
  profileId,
  headline = "",
  phone = "",
  bio = "",
  years = 1,
  paymentError = false,
}: {
  name: string;
  email: string;
  draft: CandidateDetails | null;
  profileId: string | null;
  headline?: string;
  phone?: string;
  bio?: string;
  years?: number;
  paymentError?: boolean;
}) {
  const [state, setState] = useState<ActionState>({ error: "" });
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState<CandidateDetails>(() => {
    const base = draft ?? emptyCandidateDetails();
    return {
      ...base,
      personal: {
        ...emptyPersonal(),
        ...base.personal,
        name: base.personal?.name || name,
        headline: base.personal?.headline || headline,
        email: base.personal?.email || email,
        phone: base.personal?.phone || phone,
        bio: base.personal?.bio || bio,
      },
    };
  });
  const [skill, setSkill] = useState("");
  const [notice, setNotice] = useState("");
  const [category, setCategory] = useState<string>(details.personal.category || categories[0].id);
  const [photoEntries, setPhotoEntries] = useState<FileEntry[]>([]);
  const [resumeEntries, setResumeEntries] = useState<FileEntry[]>([]);
  const [videos, setVideos] = useState<CandidateVideoRow[]>([]);
  const [publishError, setPublishError] = useState<string | null>(paymentError ? "Your payment did not complete. Please try again." : null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    fetch(`/api/v1/candidates/${profileId}/videos`)
      .then((res) => (res.ok ? res.json() : Promise.resolve({ videos: [] })))
      .then((body: { videos: CandidateVideoRow[] }) => {
        if (!cancelled && Array.isArray(body.videos)) {
          setVideos(body.videos);
        }
      })
      .catch(() => { /* ignore load failure — empty state */ });
    return () => { cancelled = true; };
  }, [profileId]);

  const videoCount = videos.length;
  const educationQualification = details.education[0]?.qualification ?? "";
  const requiresEnglish = ["diploma", "degree", "masters", "phd", "bachelors", "master", "doctorate"].includes(educationQualification.toLowerCase());
  const videoLanguage: VideoLanguage = requiresEnglish ? "english" : "english";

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
    const errors = validateStep(step, details, videoCount);
    if (errors.length > 0) {
      setNotice(errors.join(" "));
      return;
    }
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

  function handlePublish(provider: PaymentProvider, phone: string | null) {
    if (!formRef.current) return;
    const formData = new FormData(formRef.current);
    const photoFile = photoEntries.find((e) => !e.error)?.file;
    const resumeFile = resumeEntries.find((e) => !e.error)?.file;
    if (photoFile) formData.set("photo", photoFile);
    if (resumeFile) formData.set("resume", resumeFile);
    formData.set("provider", provider);
    if (phone) formData.set("phone", phone);

    console.group("🔍 initiateCandidatePublication — submitted fields");
    console.log("provider:", provider);
    console.log("phone:", phone);
    console.log("profileId:", profileId);
    console.log("videoCount:", videoCount);
    console.log("details (full object):", details);
    console.log("details.personal:", details.personal);
    console.log("details.personal.name:", details.personal.name);
    console.log("details.personal.headline:", details.personal.headline);
    console.log("details.personal.email:", details.personal.email);
    console.log("details.personal.phone:", details.personal.phone);
    console.log("details.personal.bio:", details.personal.bio);
    console.log("details.personal.bio.length:", details.personal.bio?.length ?? 0);
    console.log("details.personal.years:", details.personal.years);
    console.log("details.skillRecords:", details.skillRecords);
    console.log("details.skillRecords.length:", details.skillRecords.length);
    console.log("details.experience:", details.experience);
    console.log("details.education:", details.education);
    console.log("details.certifications:", details.certifications);
    console.log("details.preferences:", details.preferences);
    console.log("details.socialProfiles:", details.socialProfiles);
    console.log("photoFile:", photoFile?.name ?? "none");
    console.log("resumeFile:", resumeFile?.name ?? "none");
    console.log("formData entries:", Array.from(formData.entries()).map(([k, v]) => [k, v instanceof File ? `File(${v.name}, ${v.size} bytes)` : v]));
    console.groupEnd();

    startTransition(async () => {
      const result = await initiateCandidatePublication(state, formData);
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
        {step === 0 ? <PersonalStep details={details} patch={patch} /> : null}
        {step === 1 ? <ClassificationStep details={details} patch={patch} category={category} setCategory={setCategory} /> : null}
        {step === 2 ? <ExperienceStep details={details} patch={patch} skipEmploymentHistory={skipEmploymentHistory} /> : null}
        {step === 3 ? <PreferencesStep details={details} patch={patch} skill={skill} setSkill={setSkill} /> : null}
        {step === 4 ? <DocumentsStep photoEntries={photoEntries} setPhotoEntries={setPhotoEntries} resumeEntries={resumeEntries} setResumeEntries={setResumeEntries} /> : null}
        {step === 5 ? <VideoStep profileId={profileId} videos={videos} onUploaded={(v) => setVideos((prev) => [v, ...prev])} onDeleted={(vid) => setVideos((prev) => prev.filter((v) => v.id !== vid))} educationQualification={educationQualification} /> : null}
        {step === 6 ? <SocialStep details={details} patch={patch} /> : null}
        {step === 7 ? <ReviewStep details={details} name={name} headline={headline} goTo={goTo} pending={pending} onPublish={handlePublish} videoCount={videoCount} profileId={profileId} publishError={publishError} onPublishErrorClear={() => setPublishError(null)} /> : null}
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

function PersonalStep({ details, patch }: {
  details: CandidateDetails;
  patch: (partial: Partial<CandidateDetails>) => void;
}) {
  const p = details.personal;
  function setPersonal(field: keyof CandidatePersonal, value: string) {
    patch({ personal: { ...p, [field]: value } });
  }
  return (
    <div className={styles.grid}>
      <div>
        <RequiredLabel label="Full name" required />
        <input value={p.name} onChange={(e) => setPersonal("name", e.target.value)} required />
      </div>
      <div>
        <RequiredLabel label="Professional headline" required />
        <input value={p.headline} onChange={(e) => setPersonal("headline", e.target.value)} required maxLength={140} />
      </div>
      <div>
        <RequiredLabel label="Email" required />
        <input type="email" value={p.email} onChange={(e) => setPersonal("email", e.target.value)} required />
      </div>
      <div>
        <RequiredLabel label="Phone" required />
        <input value={p.phone} onChange={(e) => setPersonal("phone", e.target.value)} required />
      </div>
      <div>
        <RequiredLabel label="County" />
        <select value={p.county} onChange={(e) => setPersonal("county", e.target.value)}>{counties.map((item) => <option key={item}>{item}</option>)}</select>
      </div>
      <div>
        <RequiredLabel label="Town or city" />
        <input value={details.town} onChange={(event) => patch({ town: event.target.value })} />
      </div>
      <div className={styles.full}>
        <RequiredLabel label="Professional summary" required />
        <textarea value={p.bio} onChange={(e) => setPersonal("bio", e.target.value)} required minLength={20} />
      </div>
    </div>
  );
}

function ClassificationStep({ details, patch, category, setCategory }: {
  details: CandidateDetails;
  patch: (partial: Partial<CandidateDetails>) => void;
  category: string;
  setCategory: (value: string) => void;
}) {
  const fields = fieldsFor(category);
  const p = details.personal;
  function setPersonal(field: keyof CandidatePersonal, value: string) {
    patch({ personal: { ...p, [field]: value } });
  }
  useEffect(() => {
    if (!p.field && fields[0]) {
      setPersonal("field", fields[0].name);
    }
    if (!p.rateLabel && fields[0]) {
      setPersonal("rateLabel", fields[0].rate);
    }
    if (!p.qualification) {
      setPersonal("qualification", qualifications[2]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);
  return (
    <div className={styles.grid}>
      <div>
        <RequiredLabel label="Category" />
        <select value={category} onChange={(event) => {
          const newCategory = event.target.value;
          const newFields = fieldsFor(newCategory);
          setCategory(newCategory);
          setPersonal("category", newCategory);
          setPersonal("field", newFields[0]?.name ?? "");
          setPersonal("rateLabel", newFields[0]?.rate ?? "");
        }}>{categories.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
      </div>
      <div>
        <RequiredLabel label="Field" />
        <select value={p.field || fields[0]?.name || ""} key={category} onChange={(e) => setPersonal("field", e.target.value)}>{fields.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select>
      </div>
      <div>
        <RequiredLabel label="Qualification" />
        <select value={p.qualification || qualifications[2]} onChange={(e) => setPersonal("qualification", e.target.value)}>{qualifications.map((item) => <option key={item}>{item}</option>)}</select>
      </div>
      <div>
        <RequiredLabel label="Years of experience" required />
        <input type="number" min={0} max={60} value={p.years} onChange={(e) => setPersonal("years", e.target.value)} required />
      </div>
      <div>
        <RequiredLabel label="Rate band" />
        <select value={p.rateLabel || rateLabels[1]} onChange={(e) => setPersonal("rateLabel", e.target.value)}>{rateLabels.map((item) => <option key={item}>{item}</option>)}</select>
      </div>
      <div>
        <RequiredLabel label="Current or most recent title" />
        <input value={details.jobTitle} onChange={(event) => patch({ jobTitle: event.target.value })} />
      </div>
      <div>
        <RequiredLabel label="Industry" />
        <input value={details.industry} onChange={(event) => patch({ industry: event.target.value })} />
      </div>
      <div>
        <RequiredLabel label="Specialization" />
        <input value={details.specialization} onChange={(event) => patch({ specialization: event.target.value })} />
      </div>
      <div className={styles.full}>
        <LocationInput values={details.preferredLocations} onChange={(values) => patch({ preferredLocations: values })} />
      </div>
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
          <div>
            <RequiredLabel label="Institution" />
            <input value={item.institution} onChange={(event) => patch({ education: details.education.map((entry, entryIndex) => (entryIndex === index ? { ...entry, institution: event.target.value } : entry)) })} />
          </div>
          <div>
            <RequiredLabel label="Qualification" />
            <input value={item.qualification} onChange={(event) => patch({ education: details.education.map((entry, entryIndex) => (entryIndex === index ? { ...entry, qualification: event.target.value } : entry)) })} />
          </div>
          <div>
            <RequiredLabel label="Field of study" />
            <input value={item.field} onChange={(event) => patch({ education: details.education.map((entry, entryIndex) => (entryIndex === index ? { ...entry, field: event.target.value } : entry)) })} />
          </div>
          <div>
            <RequiredLabel label="Start year" />
            <input value={item.startYear} onChange={(event) => patch({ education: details.education.map((entry, entryIndex) => (entryIndex === index ? { ...entry, startYear: event.target.value } : entry)) })} />
          </div>
          <div>
            <RequiredLabel label="Completion year" />
            <input value={item.endYear} onChange={(event) => patch({ education: details.education.map((entry, entryIndex) => (entryIndex === index ? { ...entry, endYear: event.target.value } : entry)) })} />
          </div>
        </div>
      ))}
      <button className={styles.add} type="button" onClick={() => patch({ education: [...details.education, { institution: "", qualification: "", field: "", startYear: "", endYear: "", current: false }] })}>Add education</button>
      <h3 className={styles.stepTitle}>Certifications</h3>
      {details.certifications.map((item, index) => (
        <div className={styles.row} key={index}>
          <div>
            <RequiredLabel label="Credential" />
            <input value={item.name} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, name: event.target.value } : entry)) })} />
          </div>
          <div>
            <RequiredLabel label="Issuer" />
            <input value={item.issuer} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, issuer: event.target.value } : entry)) })} />
          </div>
          <div>
            <RequiredLabel label="Issued" />
            <input placeholder="2024-06" value={item.issued} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, issued: event.target.value } : entry)) })} />
          </div>
          <div>
            <RequiredLabel label="Verification URL" />
            <input value={item.url} onChange={(event) => patch({ certifications: details.certifications.map((entry, entryIndex) => (entryIndex === index ? { ...entry, url: event.target.value } : entry)) })} />
          </div>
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
        <div>
          <RequiredLabel label="Add a skill" />
          <input value={skill} onChange={(event) => setSkill(event.target.value)} />
        </div>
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
        <div>
          <RequiredLabel label="Skill level for the last skill" />
          <select value={details.skillRecords.at(-1)?.level ?? ""} onChange={(event) => {
            const level = event.target.value as SkillLevel;
            patch({ skillRecords: details.skillRecords.map((item, index) => (index === details.skillRecords.length - 1 ? { ...item, level } : item)) });
          }}>{levels.map((level) => <option key={level || "unset"} value={level}>{level || "Not specified"}</option>)}</select>
        </div>
      ) : null}
      <h3 className={styles.stepTitle}>Work preferences</h3>
      <div className={styles.grid}>
        <div>
          <RequiredLabel label="Work arrangement" />
          <select value={details.preferences.arrangement} onChange={(event) => patch({ preferences: { ...details.preferences, arrangement: event.target.value as CandidateDetails["preferences"]["arrangement"] } })}><option value="">Not specified</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option></select>
        </div>
        <div>
          <RequiredLabel label="Availability" />
          <select value={availabilities.some((a) => a === details.preferences.availability) ? details.preferences.availability : availabilities[0]} onChange={(event) => patch({ preferences: { ...details.preferences, availability: event.target.value } })}>
            {availabilities.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div>
          <RequiredLabel label="Desired employment types" />
          <input value={details.preferences.employmentTypes.join(", ")} placeholder="full-time, contract" onChange={(event) => patch({ preferences: { ...details.preferences, employmentTypes: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) as CandidateDetails["preferences"]["employmentTypes"] } })} />
        </div>
        <div>
          <RequiredLabel label="Expected salary or rate" />
          <input value={details.preferences.salaryAmount} onChange={(event) => patch({ preferences: { ...details.preferences, salaryAmount: event.target.value } })} />
        </div>
        <div>
          <RequiredLabel label="Currency" />
          <select value={details.preferences.currency} onChange={(event) => patch({ preferences: { ...details.preferences, currency: event.target.value === "USD" ? "USD" : "KES" } })}><option value="KES">KES</option><option value="USD">USD</option></select>
        </div>
        <div>
          <RequiredLabel label="Salary mode" />
          <select value={details.preferences.salaryMode} onChange={(event) => patch({ preferences: { ...details.preferences, salaryMode: event.target.value as CandidateDetails["preferences"]["salaryMode"] } })}><option value="">Not specified</option><option value="negotiable">Negotiable</option><option value="fixed">Fixed</option></select>
        </div>
      </div>
    </>
  );
}

function DocumentsStep({ photoEntries, setPhotoEntries, resumeEntries, setResumeEntries }: {
  photoEntries: FileEntry[];
  setPhotoEntries: (entries: FileEntry[]) => void;
  resumeEntries: FileEntry[];
  setResumeEntries: (entries: FileEntry[]) => void;
}) {
  return (
    <>
      <p className={styles.notice}>Your phone, email, and resume stay private. Name, headline, skills, and work history can be shown in search.</p>
      <div className={styles.grid}>
        <div className={styles.full}>
          <FileList label="Profile photo" accept="image/jpeg,image/png,image/webp" maxBytes={2_000_000} maxFiles={1} entries={photoEntries} onChange={setPhotoEntries} />
        </div>
        <div className={styles.full}>
          <FileList label="Resume PDF" accept="application/pdf" maxBytes={5_000_000} maxFiles={1} entries={resumeEntries} onChange={setResumeEntries} />
        </div>
      </div>
      <p className={styles.notice}>National ID upload will be available when the verification workflow is enabled. Your national ID is never shown to employers.</p>
    </>
  );
}

function VideoStep({ profileId, videos, onUploaded, onDeleted, educationQualification }: {
  profileId: string | null;
  videos: CandidateVideoRow[];
  onUploaded: (video: CandidateVideoRow) => void;
  onDeleted: (videoId: string) => void;
  educationQualification: string;
}) {
  const requiresEnglish = ["diploma", "degree", "masters", "phd", "bachelors", "master", "doctorate"].includes(educationQualification.toLowerCase());
  const languageNote = requiresEnglish
    ? "English is required."
    : "English or Kiswahili is accepted.";
  const language: VideoLanguage = "english";

  if (!profileId) {
    return (
      <>
        <h3 className={styles.stepTitle}>Video introductions</h3>
        <p className={styles.notice}>Save your profile first to start uploading video introductions.</p>
      </>
    );
  }

  return (
    <>
      <h3 className={styles.stepTitle}>Video introductions</h3>
      <p className={styles.notice}>A video introduction is required to publish your profile. Upload a general introduction and a guided introduction with structured questions.</p>
      <div className={styles.grid}>
        <div className={styles.full}>
          <VideoUploader
            kind="general"
            profileId={profileId}
            existingVideos={videos}
            language={language}
            onUploaded={onUploaded}
            onDeleted={onDeleted}
          />
        </div>
        <div className={styles.full}>
          <VideoUploader
            kind="guided"
            profileId={profileId}
            existingVideos={videos}
            language={language}
            onUploaded={onUploaded}
            onDeleted={onDeleted}
          />
        </div>
      </div>
      <h4 className={styles.subTitle}>Guided questions</h4>
      <ol className={styles.questionList}>
        {guidedQuestions.map((question) => <li key={question}>{question}</li>)}
      </ol>
      <p className={styles.notice}>{languageNote}</p>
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
        <div>
          <RequiredLabel label="LinkedIn" />
          <input value={details.socialProfiles.linkedin} placeholder="https://linkedin.com/in/..." onChange={(event) => patch({ socialProfiles: { ...details.socialProfiles, linkedin: event.target.value } })} />
        </div>
        <div>
          <RequiredLabel label="GitHub" />
          <input value={details.socialProfiles.github} placeholder="https://github.com/..." onChange={(event) => patch({ socialProfiles: { ...details.socialProfiles, github: event.target.value } })} />
        </div>
        <div>
          <RequiredLabel label="Portfolio website" />
          <input value={details.socialProfiles.portfolio} placeholder="https://..." onChange={(event) => patch({ socialProfiles: { ...details.socialProfiles, portfolio: event.target.value } })} />
        </div>
        <div>
          <RequiredLabel label="Twitter / X" />
          <input value={details.socialProfiles.twitter} placeholder="https://twitter.com/..." onChange={(event) => patch({ socialProfiles: { ...details.socialProfiles, twitter: event.target.value } })} />
        </div>
        <div className={styles.full}>
          <RequiredLabel label="Other profile" />
          <input value={details.socialProfiles.other} placeholder="https://..." onChange={(event) => patch({ socialProfiles: { ...details.socialProfiles, other: event.target.value } })} />
        </div>
      </div>
      <p className={styles.notice}>These links are visible to employers who have unlocked your profile. Public visitors see only your name, headline, and skills.</p>
    </>
  );
}

function ReviewStep({ details, name, headline, goTo, pending, onPublish, videoCount, profileId, publishError, onPublishErrorClear }: {
  details: CandidateDetails;
  name: string;
  headline: string;
  goTo: (step: number) => void;
  pending: boolean;
  onPublish: (provider: PaymentProvider, phone: string | null) => void;
  videoCount: number;
  profileId: string | null;
  publishError: string | null;
  onPublishErrorClear: () => void;
}) {
  const PUBLICATION_FEE_CENTS = 50_000;
  const PUBLICATION_CURRENCY = "KES";
  const videoMissing = videoCount < 1;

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
          <p>{videoCount} video{videoCount === 1 ? "" : "s"} uploaded</p>
          <span className={styles.editLink}>Edit</span>
        </button>
        <button type="button" className={styles.reviewCard} onClick={() => goTo(6)}>
          <h4>Social profiles</h4>
          <p>{Object.values(details.socialProfiles).filter(Boolean).length} links added</p>
          <span className={styles.editLink}>Edit</span>
        </button>
      </div>
      <div className={styles.publishSection}>
        {publishError ? (
          <p className={styles.error}>{publishError}</p>
        ) : null}
        {videoMissing ? (
          <>
            <p className={styles.error}>Upload at least one video introduction to publish your profile.</p>
            <button type="button" className={styles.publishButton} disabled onClick={() => goTo(5)}>Publish profile</button>
          </>
        ) : !profileId ? (
          <p className={styles.notice}>Save your profile first to publish.</p>
        ) : (
          <>
            <p className={styles.notice}>Publishing requires a one-time publication fee. Your profile becomes visible to employers after payment is confirmed.</p>
            <PaymentProviderSelect
              feeAmountCents={PUBLICATION_FEE_CENTS}
              currency={PUBLICATION_CURRENCY}
              onSubmit={(provider, phone) => { onPublishErrorClear(); onPublish(provider, phone); }}
              disabled={pending}
            />
          </>
        )}
      </div>
    </>
  );
}

function JobRow({ job, onChange }: { job: ExperienceRecord; onChange: (job: ExperienceRecord) => void }) {
  return (
    <div className={styles.row}>
      <div>
        <RequiredLabel label="Job title" />
        <input value={job.title} onChange={(event) => onChange({ ...job, title: event.target.value })} />
      </div>
      <div>
        <RequiredLabel label="Employer" />
        <input value={job.employer} onChange={(event) => onChange({ ...job, employer: event.target.value })} />
      </div>
      <div>
        <RequiredLabel label="Type" />
        <select value={job.employmentType} onChange={(event) => onChange({ ...job, employmentType: event.target.value })}>{["full-time", "part-time", "contract", "temporary", "internship"].map((item) => <option key={item}>{item}</option>)}</select>
      </div>
      <div>
        <RequiredLabel label="Start month" />
        <input placeholder="2022-01" value={job.start} onChange={(event) => onChange({ ...job, start: event.target.value })} />
      </div>
      <div>
        <RequiredLabel label="End month" />
        <input placeholder="2024-06" value={job.end} onChange={(event) => onChange({ ...job, end: event.target.value })} />
      </div>
      <label>Currently working<input type="checkbox" checked={job.current} onChange={(event) => onChange({ ...job, current: event.target.checked, end: event.target.checked ? "" : job.end })} /></label>
      <div className={styles.full}>
        <RequiredLabel label="Responsibilities" />
        <input value={job.responsibilities} onChange={(event) => onChange({ ...job, responsibilities: event.target.value })} />
      </div>
    </div>
  );
}
