export type VerificationStatus = "pending" | "approved" | "rejected" | "unverified" | "verified";
export type AccountStatus = "active" | "suspended" | "deleted";
export type PaymentStatus = "pending" | "completed" | "failed" | "refunded" | "paid";
export type CategoryType = "industry" | "occupation" | "skill";
export type VerificationDecision = "approved" | "rejected";

export type AdminStats = {
  totalCandidates: number;
  totalEmployers: number;
  pendingVerifications: number;
  activePackages: number;
  revenueCents: number;
};

export type PaginationEnvelope<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  nextCursor: string | null;
};

export type AdminCandidateListItem = {
  id: string;
  fullName: string;
  headline: string;
  verificationStatus: string;
  accountStatus: string;
  profileCompletion: number;
  createdAt: string;
};

export type AdminCandidateDetail = {
  id: string;
  email: string;
  fullName: string;
  headline: string;
  bio: string;
  verificationStatus: string;
  profileCompletion: number;
  profileStatus: string;
  phone: string;
  accountStatus: string;
  createdAt: string;
};

export type AdminEmployerListItem = {
  id: string;
  organization: string;
  contactName: string;
  accountStatus: string;
  createdAt: string;
};

export type AdminEmployerDetail = {
  id: string;
  email: string;
  organization: string;
  contactName: string;
  about: string;
  accountStatus: string;
  createdAt: string;
};

export type VerificationQueueEntry = {
  id: string;
  candidateId: string | null;
  employerId: string | null;
  subjectType: "candidate" | "employer";
  documentType: string | null;
  status: string;
  candidateName: string | null;
  organization: string | null;
  createdAt: string;
};

export type VerificationRecord = {
  id: string;
  candidateId: string;
  documentType: string;
  status: string;
  reviewerId: string | null;
  reviewNotes: string;
  premiumCategoryAwarded: string | null;
  storageKey: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminPaymentTransaction = {
  id: string;
  employerId: string;
  packageId: string;
  provider: string;
  providerRef: string;
  status: string;
  amountCents: number;
  currency: string;
  paidAt: string | null;
  createdAt: string;
  organization: string;
  packageName: string;
};

export type RevenueSummary = {
  totalRevenueCents: number;
  transactionCount: number;
  refundTotalCents: number;
};

export type AdminPaymentsResponse = {
  items: AdminPaymentTransaction[];
  page: number;
  pageSize: number;
  total: number;
  revenueSummary: RevenueSummary;
};

export type AdminPackage = {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  currency: string;
  accessDurationDays: number;
  contactUnlockLimit: number;
  permittedFeatures: string[];
  packageType: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AdminCategory = {
  id: string;
  name: string;
  type: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AuditLogEntry = {
  id: string;
  adminId: string;
  actionType: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
  adminEmail: string;
};

export type AdminActivityEntry = AuditLogEntry;
export type AdminUserListItem = {
  id: string;
  clerkUserId: string;
  email: string | null;
  status: string;
  roles: string[];
  createdAt: string;
};

export type AdminUserDetail = {
  user: {
    id: string;
    clerkUserId: string;
    email: string | null;
    status: string;
    createdAt: string;
    updatedAt: string;
  };
  roles: string[];
  auditLog: AuditLogEntry[];
};

export type AdminUserListResponse = {
  items: AdminUserListItem[];
  page: number;
  pageSize: number;
  total: number;
  adminCount: number;
};