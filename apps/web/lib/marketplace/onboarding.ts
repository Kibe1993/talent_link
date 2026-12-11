import type {
  CandidateDetails,
  CandidatePersonal,
  CertificationRecord,
  EducationRecord,
  EmployerDetails,
  ExperienceRecord,
  Profile,
  SkillLevel,
  SkillRecord,
  WorkPreferences,
} from "./types";

const levels = new Set<SkillLevel>(["", "beginner", "intermediate", "advanced", "expert"]);
const arrangements = new Set(["", "remote", "hybrid", "onsite"]);
const salaryModes = new Set(["", "negotiable", "fixed"]);
const employmentTypes = new Set(["full-time", "part-time", "contract", "temporary", "internship"]);

export function normalizeSkill(label: string) {
  return label.trim().replace(/\s+/g, " ").toLowerCase();
}

export function emptyPreferences(): WorkPreferences {
  return {
    employmentTypes: [],
    arrangement: "",
    preferredLocation: "",
    availability: "",
    salaryAmount: "",
    currency: "KES",
    salaryMode: "",
  };
}

export function emptyPersonal(): CandidatePersonal {
  return {
    name: "",
    headline: "",
    email: "",
    phone: "",
    county: "Nairobi",
    bio: "",
    category: "",
    field: "",
    qualification: "",
    years: "",
    rateLabel: "",
  };
}

export function emptyCandidateDetails(): CandidateDetails {
  return {
    personal: emptyPersonal(),
    town: "",
    preferredLocations: [],
    jobTitle: "",
    industry: "",
    specialization: "",
    skillRecords: [],
    experience: [],
    education: [],
    certifications: [],
    preferences: emptyPreferences(),
    socialProfiles: { linkedin: "", github: "", portfolio: "", twitter: "", other: "" },
    visibility: "public",
  };
}

export function emptyEmployerDetails(): EmployerDetails {
  return {
    tradingName: "",
    website: "",
    industry: "",
    companySize: "",
    yearEstablished: "",
    country: "Kenya",
    town: "",
    address: "",
    operatingLocations: [],
    contactName: "",
    contactTitle: "",
    contactEmail: "",
    contactPhone: "",
    services: "",
    departments: [],
    jobTitles: [],
    fields: [],
    skills: [],
    experienceLevels: [],
    qualifications: [],
    employmentTypes: [],
    hiringLocations: [],
    logoFile: null,
  };
}

function text(value: unknown, max: number) {
  return String(value ?? "").trim().slice(0, max);
}

function stringList(value: unknown, maxItems: number, maxLen: number) {
  const source = Array.isArray(value) ? value : String(value ?? "").split(",");
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of source) {
    const clean = text(item, maxLen);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) {
      break;
    }
  }
  return out;
}

function monthOk(value: string) {
  return value === "" || /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

function yearOk(value: string) {
  return value === "" || /^(19|20)\d{2}$/.test(value);
}

export function parseCandidateDetails(value: unknown): { ok: true; details: CandidateDetails } | { ok: false; error: string } {
  const raw = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  if (!raw) {
    return { ok: false, error: "Profile details are missing." };
  }
  const skills: SkillRecord[] = [];
  const seen = new Set<string>();
  for (const item of Array.isArray(raw.skillRecords) ? raw.skillRecords : []) {
    const record = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : null;
    const label = text(record?.label, 80);
    if (!label) {
      continue;
    }
    const normalized = normalizeSkill(label);
    if (seen.has(normalized)) {
      return { ok: false, error: `Skill “${label}” is listed twice.` };
    }
    seen.add(normalized);
    const level = text(record?.level, 20) as SkillLevel;
    if (!levels.has(level)) {
      return { ok: false, error: "Choose a valid skill level." };
    }
    const yearsRaw = record?.years;
    const years = yearsRaw === "" || yearsRaw === null || yearsRaw === undefined ? null : Number(yearsRaw);
    if (years !== null && (!Number.isInteger(years) || years < 0 || years > 60)) {
      return { ok: false, error: "Skill experience must be a whole number from 0 to 60." };
    }
    skills.push({
      label,
      normalized,
      category: text(record?.category, 80),
      level,
      years,
      taxonomyId: null,
    });
    if (skills.length > 40) {
      return { ok: false, error: "Add at most 40 skills." };
    }
  }

  const experience: ExperienceRecord[] = [];
  for (const item of Array.isArray(raw.experience) ? raw.experience : []) {
    const record = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
    const title = text(record.title, 120);
    if (!title && !text(record.employer, 120)) {
      continue;
    }
    const start = text(record.start, 7);
    const end = text(record.end, 7);
    const current = Boolean(record.current);
    if (!title || !text(record.employer, 120) || !monthOk(start) || !start) {
      return { ok: false, error: "Each job needs a title, employer, and a start month." };
    }
    if (!monthOk(end) || (end && start && end < start && !current)) {
      return { ok: false, error: "A job end month cannot be earlier than its start month." };
    }
    const employmentType = text(record.employmentType, 40);
    if (employmentType && !employmentTypes.has(employmentType)) {
      return { ok: false, error: "Choose a valid employment type." };
    }
    experience.push({
      title,
      employer: text(record.employer, 120),
      employmentType,
      start,
      end: current ? "" : end,
      current,
      responsibilities: text(record.responsibilities, 1000),
      achievements: text(record.achievements, 1000),
    });
    if (experience.length > 20) {
      return { ok: false, error: "Add at most 20 jobs." };
    }
  }

  const education: EducationRecord[] = [];
  for (const item of Array.isArray(raw.education) ? raw.education : []) {
    const record = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
    const institution = text(record.institution, 160);
    if (!institution && !text(record.qualification, 120)) {
      continue;
    }
    const startYear = text(record.startYear, 4);
    const endYear = text(record.endYear, 4);
    const current = Boolean(record.current);
    if (!institution || !text(record.qualification, 120) || !yearOk(startYear) || !yearOk(endYear)) {
      return { ok: false, error: "Each education entry needs an institution, qualification, and valid years." };
    }
    if (endYear && startYear && endYear < startYear && !current) {
      return { ok: false, error: "An education end year cannot be earlier than its start year." };
    }
    education.push({
      institution,
      qualification: text(record.qualification, 120),
      field: text(record.field, 120),
      startYear,
      endYear: current ? "" : endYear,
      current,
    });
  }

  const certifications: CertificationRecord[] = [];
  for (const item of Array.isArray(raw.certifications) ? raw.certifications : []) {
    const record = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
    const name = text(record.name, 160);
    if (!name) {
      continue;
    }
    const issued = text(record.issued, 7);
    const expires = text(record.expires, 7);
    if (!monthOk(issued) || !monthOk(expires)) {
      return { ok: false, error: "Certificate dates must be a month, such as 2024-06." };
    }
    const url = text(record.url, 300);
    if (url && !/^https:\/\//.test(url)) {
      return { ok: false, error: "A credential link must start with https://." };
    }
    certifications.push({ name, issuer: text(record.issuer, 160), issued, expires, url });
  }

  const prefs = typeof raw.preferences === "object" && raw.preferences !== null ? (raw.preferences as Record<string, unknown>) : {};
  const arrangement = text(prefs.arrangement, 20);
  const salaryMode = text(prefs.salaryMode, 20);
  if (!arrangements.has(arrangement) || !salaryModes.has(salaryMode)) {
    return { ok: false, error: "Choose a valid work arrangement." };
  }
  const salaryAmount = text(prefs.salaryAmount, 12);
  if (salaryAmount && !/^\d{1,9}$/.test(salaryAmount)) {
    return { ok: false, error: "Salary or rate must be a whole number." };
  }
  const currency = text(prefs.currency, 3) === "USD" ? "USD" : "KES";
  const selectedTypes = stringList(prefs.employmentTypes, 5, 20).filter((item) => employmentTypes.has(item));

  const socialRaw = typeof raw.socialProfiles === "object" && raw.socialProfiles !== null ? (raw.socialProfiles as Record<string, unknown>) : {};
  const socialFields = ["linkedin", "github", "portfolio", "twitter", "other"] as const;
  const socialProfiles: Record<string, string> = {};
  for (const key of socialFields) {
    const url = text(socialRaw[key], 300);
    if (url && !/^https:\/\//.test(url)) {
      return { ok: false, error: `Social profile link for ${key} must start with https://.` };
    }
    socialProfiles[key] = url;
  }

  const personalRaw = typeof raw.personal === "object" && raw.personal !== null ? (raw.personal as Record<string, unknown>) : {};
  const personal: CandidatePersonal = {
    name: text(personalRaw.name, 120),
    headline: text(personalRaw.headline, 140),
    email: text(personalRaw.email, 160),
    phone: text(personalRaw.phone, 30),
    county: text(personalRaw.county, 80) || "Nairobi",
    bio: text(personalRaw.bio, 2000),
    category: text(personalRaw.category, 40),
    field: text(personalRaw.field, 120),
    qualification: text(personalRaw.qualification, 120),
    years: text(personalRaw.years, 3),
    rateLabel: text(personalRaw.rateLabel, 40),
  };

  return {
    ok: true,
    details: {
      personal,
      town: text(raw.town, 80),
      preferredLocations: stringList(raw.preferredLocations, 8, 80),
      jobTitle: text(raw.jobTitle, 120),
      industry: text(raw.industry, 80),
      specialization: text(raw.specialization, 120),
      skillRecords: skills,
      experience,
      education,
      certifications,
      preferences: {
        employmentTypes: selectedTypes,
        arrangement: arrangement as WorkPreferences["arrangement"],
        preferredLocation: text(prefs.preferredLocation, 80),
        availability: text(prefs.availability, 80),
        salaryAmount,
        currency,
        salaryMode: salaryMode as WorkPreferences["salaryMode"],
      },
      socialProfiles: {
        linkedin: socialProfiles.linkedin ?? "",
        github: socialProfiles.github ?? "",
        portfolio: socialProfiles.portfolio ?? "",
        twitter: socialProfiles.twitter ?? "",
        other: socialProfiles.other ?? "",
      },
      visibility: "public",
    },
  };
}

export function candidateEssentials(input: { name: string; headline: string; phone: string; county: string; field: string; bio: string; details: CandidateDetails }) {
  if (input.name.trim().length < 2 || input.headline.trim().length < 2 || input.bio.trim().length < 20) {
    return "Add your name, a headline, and a short professional summary.";
  }
  if (input.phone.replace(/\D/g, "").length < 9 || !input.county || !input.field) {
    return "Add a phone number, county, and profession.";
  }
  if (input.details.skillRecords.length === 0) {
    return "Add at least one skill.";
  }
  return null;
}

export function candidateReadiness(profile: Pick<Profile, "name" | "phone" | "county" | "email" | "headline" | "bio" | "field" | "skills" | "resumeFile" | "details">) {
  const details = profile.details ?? emptyCandidateDetails();
  const sections = [
    { id: "contact", done: Boolean(profile.name && profile.phone && profile.county && profile.email) },
    { id: "profession", done: Boolean(profile.headline && profile.bio && profile.field) },
    { id: "skills", done: details.skillRecords.length > 0 || profile.skills.length > 0 },
    { id: "history", done: details.experience.length > 0 || details.education.length > 0 },
    { id: "documents", done: Boolean(profile.resumeFile) },
  ];
  const done = sections.filter((item) => item.done).length;
  const ready = sections.filter((item) => item.id === "contact" || item.id === "profession" || item.id === "skills").every((item) => item.done);
  return { percent: Math.round((done / sections.length) * 100), ready, sections };
}

export function parseEmployerDetails(value: unknown, previousLogo: string | null): { ok: true; details: EmployerDetails } | { ok: false; error: string } {
  const raw = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  if (!raw) {
    return { ok: false, error: "Company details are missing." };
  }
  const year = text(raw.yearEstablished, 4);
  if (year && !yearOk(year)) {
    return { ok: false, error: "Year established must be a four-digit year." };
  }
  const website = text(raw.website, 200);
  if (website && !/^https:\/\//.test(website)) {
    return { ok: false, error: "The website must start with https://." };
  }
  const contactEmail = text(raw.contactEmail, 120);
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return { ok: false, error: "The business email is not valid." };
  }
  const contactPhone = text(raw.contactPhone, 30);
  if (contactPhone && contactPhone.replace(/\D/g, "").length < 9) {
    return { ok: false, error: "The business phone number is too short." };
  }
  return {
    ok: true,
    details: {
      tradingName: text(raw.tradingName, 120),
      website,
      industry: text(raw.industry, 80),
      companySize: text(raw.companySize, 40),
      yearEstablished: year,
      country: text(raw.country, 80) || "Kenya",
      town: text(raw.town, 80),
      address: text(raw.address, 200),
      operatingLocations: stringList(raw.operatingLocations, 8, 80),
      contactName: text(raw.contactName, 80),
      contactTitle: text(raw.contactTitle, 80),
      contactEmail,
      contactPhone,
      services: text(raw.services, 1000),
      departments: stringList(raw.departments, 12, 80),
      jobTitles: stringList(raw.jobTitles, 20, 80),
      fields: stringList(raw.fields, 12, 80),
      skills: stringList(raw.skills, 30, 80).map(normalizeSkill),
      experienceLevels: stringList(raw.experienceLevels, 8, 40),
      qualifications: stringList(raw.qualifications, 12, 80),
      employmentTypes: stringList(raw.employmentTypes, 5, 20).filter((item) => employmentTypes.has(item)),
      hiringLocations: stringList(raw.hiringLocations, 8, 80),
      logoFile: previousLogo,
    },
  };
}

export function employerReadiness(profile: { organization: string; county: string; about: string; details?: EmployerDetails | null }) {
  const details = profile.details ?? emptyEmployerDetails();
  const sections = [
    { id: "identity", done: profile.organization.trim().length >= 2 && Boolean(details.industry) },
    { id: "location", done: Boolean(profile.county && details.town) },
    { id: "contact", done: Boolean(details.contactName && details.contactEmail) },
    { id: "hiring", done: details.jobTitles.length > 0 || details.skills.length > 0 },
  ];
  const done = sections.filter((item) => item.done).length;
  return { percent: Math.round((done / sections.length) * 100), sections };
}
