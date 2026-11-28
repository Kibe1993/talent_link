"use client";

import { useState } from "react";
import { useActionState } from "react";
import { completeEmployerOnboarding, type ActionState } from "@/lib/marketplace/actions";
import { counties } from "@/lib/marketplace/catalog";
import { emptyEmployerDetails } from "@/lib/marketplace/onboarding";
import type { EmployerDetails } from "@/lib/marketplace/types";
import styles from "./CandidateOnboarding.module.css";

const steps = ["Company", "Contact", "Hiring"];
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

  function patch(partial: Partial<EmployerDetails>) {
    setCompany((current) => ({ ...current, ...partial }));
  }

  return (
    <form className={styles.wrap} action={action}>
      <input type="hidden" name="details" value={JSON.stringify(company)} />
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
      <div className={styles.panel}>
        {step === 0 ? (
          <div className={styles.grid}>
            <label>
              Organization name
              <input name="organization" defaultValue={organization} required />
            </label>
            <label>
              Trading name
              <input value={company.tradingName} onChange={(event) => patch({ tradingName: event.target.value })} />
            </label>
            <label>
              Website
              <input value={company.website} placeholder="https://" onChange={(event) => patch({ website: event.target.value })} />
            </label>
            <label>
              Industry
              <input value={company.industry} onChange={(event) => patch({ industry: event.target.value })} />
            </label>
            <label>
              Company size
              <input value={company.companySize} onChange={(event) => patch({ companySize: event.target.value })} />
            </label>
            <label>
              Year established
              <input value={company.yearEstablished} onChange={(event) => patch({ yearEstablished: event.target.value })} />
            </label>
            <label>
              County
              <select name="county" defaultValue={county || "Nairobi"}>
                {counties.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Town or city
              <input value={company.town} onChange={(event) => patch({ town: event.target.value })} />
            </label>
            <label>
              About the company
              <textarea name="about" defaultValue={about} />
            </label>
            <label>
              Logo
              <input name="logo" type="file" accept="image/jpeg,image/png,image/webp" />
            </label>
          </div>
        ) : null}
        {step === 1 ? (
          <div className={styles.grid}>
            <label>
              Contact name
              <input value={company.contactName} onChange={(event) => patch({ contactName: event.target.value })} />
            </label>
            <label>
              Job title
              <input value={company.contactTitle} onChange={(event) => patch({ contactTitle: event.target.value })} />
            </label>
            <label>
              Business email
              <input value={company.contactEmail} onChange={(event) => patch({ contactEmail: event.target.value })} />
            </label>
            <label>
              Business phone
              <input value={company.contactPhone} onChange={(event) => patch({ contactPhone: event.target.value })} />
            </label>
            <label>
              Address
              <input value={company.address} onChange={(event) => patch({ address: event.target.value })} />
            </label>
            <label>
              Services or products
              <textarea value={company.services} onChange={(event) => patch({ services: event.target.value })} />
            </label>
          </div>
        ) : null}
        {step === 2 ? (
          <div className={styles.grid}>
            <label>
              Job titles you hire
              <input value={company.jobTitles.join(", ")} onChange={(event) => patch({ jobTitles: split(event.target.value) })} />
            </label>
            <label>
              Skills you often need
              <input value={company.skills.join(", ")} onChange={(event) => patch({ skills: split(event.target.value) })} />
            </label>
            <label>
              Qualifications
              <input value={company.qualifications.join(", ")} onChange={(event) => patch({ qualifications: split(event.target.value) })} />
            </label>
            <label>
              Hiring locations
              <input value={company.hiringLocations.join(", ")} onChange={(event) => patch({ hiringLocations: split(event.target.value) })} />
            </label>
          </div>
        ) : null}
      </div>
      <div className={styles.actions}>
        {step > 0 ? (
          <button className={styles.secondary} type="button" onClick={() => setStep(step - 1)}>
            Back
          </button>
        ) : null}
        {step < steps.length - 1 ? (
          <button type="button" onClick={() => setStep(step + 1)}>
            Continue
          </button>
        ) : (
          <button type="submit" disabled={pending}>
            {pending ? "Saving" : "Save company profile"}
          </button>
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
