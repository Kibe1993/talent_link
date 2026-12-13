"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { EmployerOnboarding } from "@/components/EmployerOnboarding";
import type { EmployerDetails } from "@/lib/marketplace/types";
import shell from "@/components/shell.module.css";
import styles from "./EmployerProfileView.module.css";

export function EmployerProfileView({
  organization,
  county,
  about,
  details,
  userId,
  logoCloudinaryUrl,
}: {
  organization: string;
  county: string;
  about: string;
  details: EmployerDetails | null;
  userId: string;
  logoCloudinaryUrl?: string | null;
}) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <div>
        <div className={styles.editHeader}>
          <h2 className={shell.title}>Edit your company</h2>
          <button type="button" className={styles.cancelButton} onClick={() => setEditing(false)}>
            Cancel
          </button>
        </div>
        <p className={shell.lead}>Updating the company profile does not change your subscription.</p>
        <EmployerOnboarding
          organization={organization}
          county={county}
          about={about}
          details={details}
          userId={userId}
        />
      </div>
    );
  }

  const d = details ?? emptyDetails();
  const logoUrl = logoCloudinaryUrl ?? (d.logoFile ? `/media/logos/${userId}` : null);

  return (
    <div className={styles.profile}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          {logoUrl ? (
            <img className={styles.logo} src={logoUrl} alt={`${organization} logo`} width={80} height={80} />
          ) : (
            <div className={styles.logoPlaceholder}>
              {organization.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className={shell.title}>{organization || "Unnamed company"}</h1>
            {d.tradingName ? <p className={styles.tradingName}>{d.tradingName}</p> : null}
          </div>
        </div>
        <button type="button" className={styles.editButton} onClick={() => setEditing(true)}>
          <Pencil size={16} aria-hidden="true" />
          Edit Profile
        </button>
      </div>

      <div className={styles.sections}>
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Company Information</h2>
          <dl className={styles.fieldGrid}>
            <Field label="Organization" value={organization} />
            <Field label="Trading name" value={d.tradingName} />
            <Field label="Industry" value={d.industry} />
            <Field label="County" value={county} />
            <Field label="Town / City" value={d.town} />
            <Field label="Website" value={d.website} />
            <Field label="Year established" value={d.yearEstablished} />
            <Field label="Company size" value={d.companySize} />
          </dl>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Contact Information</h2>
          <dl className={styles.fieldGrid}>
            <Field label="Contact name" value={d.contactName} />
            <Field label="Contact title" value={d.contactTitle} />
            <Field label="Business email" value={d.contactEmail} />
            <Field label="Business phone" value={d.contactPhone} />
            <Field label="Address" value={d.address} />
          </dl>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>About the Company</h2>
          {about ? <p className={styles.aboutText}>{about}</p> : <EmptyValue label="No description provided" />}
          {d.services ? (
            <div className={styles.servicesBlock}>
              <h3 className={styles.subTitle}>Services or products</h3>
              <p className={styles.aboutText}>{d.services}</p>
            </div>
          ) : null}
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Hiring Preferences</h2>
          <dl className={styles.fieldGrid}>
            <FieldList label="Job titles" values={d.jobTitles} />
            <FieldList label="Skills" values={d.skills} />
            <FieldList label="Qualifications" values={d.qualifications} />
            <FieldList label="Hiring locations" values={d.hiringLocations} />
          </dl>
        </section>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.field}>
      <dt className={styles.fieldLabel}>{label}</dt>
      <dd className={styles.fieldValue}>{value || "—"}</dd>
    </div>
  );
}

function FieldList({ label, values }: { label: string; values: string[] }) {
  return (
    <div className={styles.field}>
      <dt className={styles.fieldLabel}>{label}</dt>
      <dd className={styles.fieldValue}>
        {values.length > 0 ? values.join(", ") : "—"}
      </dd>
    </div>
  );
}

function EmptyValue({ label }: { label: string }) {
  return <p className={styles.emptyValue}>{label}</p>;
}

function emptyDetails(): EmployerDetails {
  return {
    tradingName: "", website: "", industry: "", companySize: "", yearEstablished: "",
    country: "Kenya", town: "", address: "", operatingLocations: [],
    contactName: "", contactTitle: "", contactEmail: "", contactPhone: "",
    services: "", departments: [], jobTitles: [], fields: [], skills: [],
    experienceLevels: [], qualifications: [], employmentTypes: [], hiringLocations: [],
    logoFile: null,
  };
}