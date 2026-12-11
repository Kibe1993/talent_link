export interface ResumeExtractedFields {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  skills: string[];
  experience: string;
  education: string;
}

export const emptyExtractedFields: ResumeExtractedFields = {
  fullName: "",
  email: "",
  phone: "",
  location: "",
  summary: "",
  skills: [],
  experience: "",
  education: "",
};

const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const PHONE_RE = /\+?[\d\s\-()]{10,}/;
const SECTION_RE = /^(?:#{1,6}\s*|\s*)([\w\s]+)\s*$/;

function extractFirstMatch(text: string, re: RegExp): string {
  const match = text.match(re);
  return match ? match[0].trim() : "";
}

function extractEmail(text: string): string {
  return extractFirstMatch(text, EMAIL_RE);
}

function extractPhone(text: string): string {
  const lines = text.split(/\n/);
  for (const line of lines) {
    const match = line.match(PHONE_RE);
    if (match) {
      return match[0].trim();
    }
  }
  return "";
}

function extractAfterLabel(text: string, labels: string[]): string {
  const lower = text.toLowerCase();
  for (const label of labels) {
    const idx = lower.indexOf(label);
    if (idx >= 0) {
      const after = text.slice(idx + label.length);
      const lineEnd = after.indexOf("\n");
      const value = (lineEnd >= 0 ? after.slice(0, lineEnd) : after).trim();
      if (value) {
        return value.replace(/^[:\-]\s*/, "");
      }
    }
  }
  return "";
}

function extractLocation(text: string): string {
  return extractAfterLabel(text, ["location:", "address:"]);
}

function extractSection(text: string, sectionNames: string[]): string | null {
  const lines = text.split(/\n/);
  let capturing = false;
  let captured: string[] = [];

  for (const line of lines) {
    const sectionMatch = line.match(SECTION_RE);
    if (sectionMatch) {
      const name = sectionMatch[1].trim().toLowerCase();
      if (sectionNames.includes(name)) {
        capturing = true;
        captured = [];
        continue;
      }
      if (capturing) {
        break;
      }
    }
    if (capturing && line.trim()) {
      captured.push(line.trim());
    }
  }

  return captured.length > 0 ? captured.join("\n") : null;
}

function extractSummary(text: string): string {
  const section = extractSection(text, ["summary", "objective", "profile", "about"]);
  if (section) {
    return section;
  }
  return "";
}

function extractSkills(text: string): string[] {
  const section = extractSection(text, ["skills", "technical skills", "core competencies"]);
  if (!section) {
    return [];
  }

  const items = section
    .split(/[,\n•·\-|]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 60);

  return items;
}

function extractExperience(text: string): string {
  const section = extractSection(text, ["experience", "work experience", "employment", "professional experience"]);
  if (!section) {
    return "";
  }
  return section;
}

function extractEducation(text: string): string {
  const section = extractSection(text, ["education", "academic background", "qualifications"]);
  if (!section) {
    return "";
  }
  return section;
}

function extractFullName(text: string): string {
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) {
    return "";
  }

  for (const line of lines.slice(0, 5)) {
    if (EMAIL_RE.test(line) || PHONE_RE.test(line)) {
      continue;
    }
    if (/^(?:summary|objective|profile|about|skills|experience|education|location|address|contact|references|interests|certifications?|languages?|publications?|awards?|honors?)\b/i.test(line)) {
      continue;
    }
    const words = line.split(/\s+/);
    if (words.length >= 2 && words.length <= 5 && words.every((w) => /^[A-Z][a-z'\-]+$/.test(w))) {
      return line;
    }
  }

  return "";
}

export function extractFields(text: string): ResumeExtractedFields {
  if (!text || !text.trim()) {
    return { ...emptyExtractedFields };
  }

  return {
    fullName: extractFullName(text),
    email: extractEmail(text),
    phone: extractPhone(text),
    location: extractLocation(text),
    summary: extractSummary(text),
    skills: extractSkills(text),
    experience: extractExperience(text),
    education: extractEducation(text),
  };
}