"use client";

import { useState } from "react";
import { useActionState } from "react";
import { completeEmployerOnboarding, type ActionState } from "@/lib/marketplace/actions";
import { counties, categories } from "@/lib/marketplace/catalog";
import { emptyEmployerDetails } from "@/lib/marketplace/onboarding";
import type { EmployerDetails } from "@/lib/marketplace/types";
import { Stepper, type Step, type StepStatus } from "@/components/ui/stepper";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import styles from "./EmployerOnboarding.module.css";

const stepLabels = [
  "Company details",
  "Contact & description",
  "Hiring preferences",
];

const initial: ActionState = { error: "" };

export function EmployerOnboarding({
  organization,
  county,
  about,
  details,
}: {
  organization: string;
  county: string;
  about: string;
  details: EmployerDetails | null;
}) {
  const [state, action, pending] = useActionState(completeEmployerOnboarding, initial);
  const [step, setStep] = useState(0);
  const [company, setCompany] = useState(details ?? emptyEmployerDetails());
  const [orgName, setOrgName] = useState(organization);
  const [countyValue, setCountyValue] = useState(county || "Nairobi");
  const [aboutValue, setAboutValue] = useState(about);

  function patch(partial: Partial<EmployerDetails>) {
    setCompany((current) => ({ ...current, ...partial }));
  }

  const steps: Step[] = stepLabels.map((label, index) => ({
    label,
    status: (index < step ? "complete" : index === step ? "current" : "upcoming") as StepStatus,
  }));

  return (
    <form className={styles.wrap} action={action}>
      <input type="hidden" name="details" value={JSON.stringify(company)} />
      <input type="hidden" name="organization" value={orgName} />
      <input type="hidden" name="county" value={countyValue} />
      <input type="hidden" name="about" value={aboutValue} />

      <Stepper steps={steps} current={step} />

      {state.error ? <p className={styles.error} role="alert">{state.error}</p> : null}

      {step === 0 ? (
        <div className={styles.stepContent}>
          <h2 className={styles.stepTitle}>Company details</h2>
          <p className={styles.stepLead}>Tell us about your organisation.</p>
          <div className={styles.fieldGrid}>
            <Input
              label="Organisation name"
              required
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
            />
            <Input
              label="Trading name"
              value={company.tradingName}
              onChange={(e) => patch({ tradingName: e.target.value })}
            />
            <Select
              label="Industry"
              required
              value={company.industry}
              onChange={(e) => patch({ industry: e.target.value })}
              options={[{ value: "", label: "Select industry" }, ...categories.map((item) => ({ value: item.title, label: item.title }))]}
            />
            <Select
              label="County"
              required
              value={countyValue}
              onChange={(e) => setCountyValue(e.target.value)}
              options={counties.map((item) => ({ value: item, label: item }))}
            />
            <Input
              label="Town or city"
              required
              value={company.town}
              onChange={(e) => patch({ town: e.target.value })}
            />
            <Input
              label="Website"
              placeholder="https://"
              value={company.website}
              onChange={(e) => patch({ website: e.target.value })}
            />
            <Input
              label="Year established"
              value={company.yearEstablished}
              onChange={(e) => patch({ yearEstablished: e.target.value })}
            />
            <Input
              label="Company size"
              value={company.companySize}
              onChange={(e) => patch({ companySize: e.target.value })}
            />
          </div>
          <div className={styles.fieldRow}>
            <label className={styles.fileLabel}>
              Logo (JPEG, PNG, or WebP, max 2 MB)
              <input name="logo" type="file" accept="image/jpeg,image/png,image/webp" className={styles.fileInput} />
            </label>
          </div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className={styles.stepContent}>
          <h2 className={styles.stepTitle}>Contact & description</h2>
          <p className={styles.stepLead}>How candidates and the platform reach you.</p>
          <div className={styles.fieldGrid}>
            <Input
              label="Contact name"
              required
              value={company.contactName}
              onChange={(e) => patch({ contactName: e.target.value })}
            />
            <Input
              label="Contact job title"
              value={company.contactTitle}
              onChange={(e) => patch({ contactTitle: e.target.value })}
            />
            <Input
              label="Business email"
              required
              type="email"
              value={company.contactEmail}
              onChange={(e) => patch({ contactEmail: e.target.value })}
            />
            <Input
              label="Business phone"
              required
              value={company.contactPhone}
              onChange={(e) => patch({ contactPhone: e.target.value })}
            />
            <Input
              label="Address"
              value={company.address}
              onChange={(e) => patch({ address: e.target.value })}
            />
          </div>
          <Textarea
            label="About the company"
            required
            rows={4}
            value={aboutValue}
            onChange={(e) => setAboutValue(e.target.value)}
          />
          <Textarea
            label="Services or products"
            rows={3}
            value={company.services}
            onChange={(e) => patch({ services: e.target.value })}
          />
        </div>
      ) : null}

      {step === 2 ? (
        <div className={styles.stepContent}>
          <h2 className={styles.stepTitle}>Hiring preferences</h2>
          <p className={styles.stepLead}>What roles and skills do you typically hire for?</p>
          <div className={styles.fieldGrid}>
            <Input
              label="Job titles you hire (comma-separated)"
              value={company.jobTitles.join(", ")}
              onChange={(e) => patch({ jobTitles: split(e.target.value) })}
            />
            <Input
              label="Skills you often need (comma-separated)"
              value={company.skills.join(", ")}
              onChange={(e) => patch({ skills: split(e.target.value) })}
            />
            <Input
              label="Qualifications (comma-separated)"
              value={company.qualifications.join(", ")}
              onChange={(e) => patch({ qualifications: split(e.target.value) })}
            />
            <Input
              label="Hiring locations (comma-separated)"
              value={company.hiringLocations.join(", ")}
              onChange={(e) => patch({ hiringLocations: split(e.target.value) })}
            />
          </div>
          <div className={styles.reviewSection}>
            <h3 className={styles.reviewTitle}>Review and save</h3>
            <p className={styles.reviewText}>
              Confirm your details and save your company profile. You can edit it later from the dashboard.
            </p>
          </div>
        </div>
      ) : null}

      <div className={styles.actions}>
        {step > 0 ? (
          <Button type="button" variant="secondary" onClick={() => setStep(step - 1)}>
            Back
          </Button>
        ) : null}
        {step < stepLabels.length - 1 ? (
          <Button type="button" onClick={() => setStep(step + 1)}>
            Continue
          </Button>
        ) : (
          <Button type="submit" disabled={pending}>
            {pending ? "Saving" : "Save company profile"}
          </Button>
        )}
      </div>
    </form>
  );
}

function split(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
