export type Role = "candidate" | "employer";

export type CategoryId = "artisans" | "professionals" | "informal" | "side";
export type Availability = "full-time" | "part-time" | "contract" | "casual" | "internship";
export const availabilities: Availability[] = ["full-time", "part-time", "contract", "casual", "internship"];
export type EmploymentType = "full-time" | "part-time" | "casual" | "contract" | "internship" | "attachment";
export const employmentTypes: EmploymentType[] = ["full-time", "part-time", "casual", "contract", "internship", "attachment"];
export type ApplicationStatus = "submitted" | "reviewed" | "declined";

export type PlanId = "bronze" | "silver" | "gold";

export type MembershipStatus = "active" | "inactive";

export type Membership = {
  id: string;
  accountType: Role;
  status: MembershipStatus;
  createdAt: string;
};

export type User = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: Role | null;
  createdAt: string;
  clerkId?: string;
  memberships: Membership[];
  activeAccount: Role | null;
  accountReview: boolean;
};

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role | null;
  memberships: Role[];
  accountReview: boolean;
};

export type Viewer = SessionUser & {
  subscribed: boolean;
  plan: PlanId | null;
  subscriptionExpiresAt: string | null;
  isAdmin: boolean;
};

export type SkillLevel = "" | "beginner" | "intermediate" | "advanced" | "expert";

export type SkillRecord = {
  label: string;
  normalized: string;
  category: string;
  level: SkillLevel;
  years: number | null;
  taxonomyId: string | null;
};

export type ExperienceRecord = {
  title: string;
  employer: string;
  employmentType: string;
  start: string;
  end: string;
  current: boolean;
  responsibilities: string;
  achievements: string;
};

export type EducationRecord = {
  institution: string;
  qualification: string;
  field: string;
  startYear: string;
  endYear: string;
  current: boolean;
};

export type CertificationRecord = {
  name: string;
  issuer: string;
  issued: string;
  expires: string;
  url: string;
};

export type WorkPreferences = {
  employmentTypes: string[];
  arrangement: "" | "remote" | "hybrid" | "onsite";
  preferredLocation: string;
  availability: string;
  salaryAmount: string;
  currency: "KES" | "USD";
  salaryMode: "" | "negotiable" | "fixed";
};

export type SocialProfiles = {
  linkedin: string;
  github: string;
  portfolio: string;
  twitter: string;
  other: string;
};

export type CandidatePersonal = {
  name: string;
  headline: string;
  email: string;
  phone: string;
  county: string;
  bio: string;
  category: string;
  field: string;
  qualification: string;
  years: string;
  rateLabel: string;
};

export type CandidateDetails = {
  personal: CandidatePersonal;
  town: string;
  preferredLocations: string[];
  jobTitle: string;
  industry: string;
  specialization: string;
  skillRecords: SkillRecord[];
  experience: ExperienceRecord[];
  education: EducationRecord[];
  certifications: CertificationRecord[];
  preferences: WorkPreferences;
  socialProfiles: SocialProfiles;
  visibility: "public" | "private";
};

export type EmployerDetails = {
  tradingName: string;
  website: string;
  industry: string;
  companySize: string;
  yearEstablished: string;
  country: string;
  town: string;
  address: string;
  operatingLocations: string[];
  contactName: string;
  contactTitle: string;
  contactEmail: string;
  contactPhone: string;
  services: string;
  departments: string[];
  jobTitles: string[];
  fields: string[];
  skills: string[];
  experienceLevels: string[];
  qualifications: string[];
  employmentTypes: string[];
  hiringLocations: string[];
  logoFile: string | null;
};

export type EmployerProfile = {
  userId: string;
  organization: string;
  county: string;
  about: string;
  details?: EmployerDetails | null;
};

export type SavedCandidate = {
  employerId: string;
  candidateId: string;
  createdAt: string;
};

export type VerificationStatus = "unverified" | "pending" | "verified" | "rejected";
export type PremiumCategory = "none" | "bronze" | "silver" | "gold";
export type ProfileStatus = "draft" | "published" | "pending-verification" | "verified" | "requires-attention" | "hidden-inactivity";

export type Profile = {
  id: string;
  userId: string;
  name: string;
  headline: string;
  category: CategoryId;
  field: string;
  qualification: string;
  county: string;
  years: number;
  availability: Availability;
  visible: boolean;
  rateLabel: string;
  bio: string;
  skills: string[];
  phone: string;
  email: string;
  photoFile: string | null;
  resumeFile: string | null;
  resumeName: string | null;
  details?: CandidateDetails | null;
  lastUpdatedAt?: string | null;
  verificationStatus?: VerificationStatus;
  premiumCategory?: PremiumCategory;
  profileStatus?: ProfileStatus;
  profileCompletion?: number;
};

export type PaymentProvider = "paypal" | "mpesa";

export type PaymentStatus = "pending" | "paid" | "failed";

export type Payment = {
  id: string;
  userId: string;
  plan: PlanId;
  provider: PaymentProvider;
  amount: number;
  currency: "KES";
  phone: string | null;
  status: PaymentStatus;
  providerRef: string | null;
  checkoutUrl: string | null;
  createdAt: string;
  paidAt: string | null;
};

export type SubscriptionStatus = "active" | "expired" | "cancelled";

export type Subscription = {
  id: string;
  userId: string;
  plan: PlanId;
  status: SubscriptionStatus;
  provider: PaymentProvider | "seed";
  paymentId: string | null;
  startedAt: string;
  expiresAt: string | null;
  cancelledAt: string | null;
};

export type Testimony = {
  id: string;
  name: string;
  roleLine: string;
  quote: string;
  rating: number;
  createdAt: string;
};

export type ContactMessage = {
  id: string;
  name: string;
  email: string;
  message: string;
  createdAt: string;
};

export type Job = {
  id: string;
  employerId: string;
  employerName: string;
  title: string;
  category: CategoryId;
  field: string;
  county: string;
  qualification: string;
  description: string;
  employmentType: EmploymentType;
  skills: string[];
  experienceMinYears: number;
  applicationDeadline: string | null;
  createdAt: string;
};

export type JobApplication = {
  id: string;
  jobId: string;
  employerId: string;
  candidateId: string;
  candidateName: string;
  candidateHeadline: string;
  message: string;
  status: ApplicationStatus;
  createdAt: string;
};

export type Database = {
  users: User[];
  profiles: Profile[];
  employerProfiles: EmployerProfile[];
  subscriptions: Subscription[];
  payments: Payment[];
  testimonies: Testimony[];
  messages: ContactMessage[];
  jobs: Job[];
  savedCandidates: SavedCandidate[];
  applications: JobApplication[];
};

export type TalentQuery = {
  q?: string;
  category?: string;
  field?: string;
  qualification?: string;
  county?: string;
  availability?: string;
};

export type TalentCardData = {
  id: string;
  name: string;
  headline: string;
  category: CategoryId;
  field: string;
  qualification: string;
  county: string;
  rateLabel: string;
  years: number;
  availability: Availability;
  skills: string[];
  photoUrl: string | null;
};

export type TalentProfileView = TalentCardData & {
  bio: string | null;
  phone: string | null;
  email: string | null;
  resumeUrl: string | null;
  hasResume: boolean;
  locked: boolean;
  owned: boolean;
};

export type ProfileInput = {
  name: string;
  headline: string;
  category: string;
  field: string;
  qualification: string;
  county: string;
  years: string;
  availability: string;
  visible: boolean;
  rateLabel: string;
  bio: string;
  skills: string;
  phone: string;
  email: string;
  photo: { bytes: Buffer; mime: string } | null;
  resume: { bytes: Buffer; mime: string; filename: string } | null;
  removePhoto?: boolean;
  removeResume?: boolean;
};

export type StoreCode = "forbidden" | "required" | "invalid" | "photo" | "resume" | "email" | "provider" | "live" | "missing" | "closed" | "duplicate";

export type CandidatePublishInput = {
  name: string;
  headline: string;
  category: string;
  field: string;
  qualification: string;
  county: string;
  years: string;
  rateLabel: string;
  bio: string;
  skills: string;
  phone: string;
  email: string;
  photo: { bytes: Buffer; mime: string } | null;
  resume: { bytes: Buffer; mime: string; filename: string } | null;
  details: CandidateDetails;
};

export type EmployerPublishInput = {
  organization: string;
  county: string;
  about: string;
  details: EmployerDetails;
  logo: { bytes: Buffer; mime: string } | null;
};
