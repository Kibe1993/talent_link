import axios, { type AxiosInstance } from "axios";

import { marketplaceApiBaseUrl } from "@/lib/config";

const REQUEST_TIMEOUT_MS = 2_000;

async function serverClerkToken(): Promise<string | null> {
  try {
    const { auth } = await import("@clerk/nextjs/server");
    const session = await auth();
    if (!session?.userId) {
      return null;
    }
    return session.getToken();
  } catch {
    return null;
  }
}

export async function serverApiClient(): Promise<AxiosInstance> {
  const client = axios.create({
    baseURL: marketplaceApiBaseUrl(),
    timeout: REQUEST_TIMEOUT_MS,
    headers: { "Content-Type": "application/json" },
  });

  client.interceptors.request.use(async (config) => {
    const token = await serverClerkToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  return client;
}

export async function clientApiClient(getToken: () => Promise<string | null>): Promise<AxiosInstance> {
  const client = axios.create({
    baseURL: marketplaceApiBaseUrl(),
    timeout: REQUEST_TIMEOUT_MS,
    headers: { "Content-Type": "application/json" },
  });

  client.interceptors.request.use(async (config) => {
    const token = await getToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  return client;
}

export type CandidateDashboardApiResponse = {
  profileViews: number;
  shortlistedBy: number;
  applications: number;
  unreadMessages: number;
  profileCompletion: number;
  status: string;
  isVerified: boolean;
  plan: string | null;
  lastUpdatedAt: string | null;
};

export type EmployerEntitlementSummary = {
  tier: string;
  status: string;
  daysRemaining: number;
  unlocksUsed: number;
  unlocksRemaining: number | null;
} | null;

export type RecentPayment = {
  id: string;
  amount: number;
  packageName: string;
  createdAt: string;
};

export type EmployerDashboardApiResponse = {
  savedCandidatesCount: number;
  unlockedContactsCount: number;
  jobListingsCount: number;
  activeEntitlement: EmployerEntitlementSummary;
  recentPayments: RecentPayment[];
};

export type EmployerAnalyticsApiResponse = {
  overview: {
    viewedProfiles: number;
    shortlistedCandidates: number;
    contactUnlocks: number;
    distinctViewedCandidates: number;
  };
  accessUsage: {
    tier: string;
    daysRemaining: number;
    unlocksUsed: number;
    unlocksRemaining: number | null;
  } | null;
  recentPayments: RecentPayment[];
};

export type TrendPoint = {
  date: string;
  count: number;
};

export type EmployerTrendsApiResponse = {
  period: string;
  searches: TrendPoint[];
  saves: TrendPoint[];
  unlocks: TrendPoint[];
};

export type MessageJson = {
  id: string;
  candidateId: string;
  employerId: string;
  senderRole: string;
  subject: string;
  body: string;
  read: boolean;
  createdAt: string;
  counterpartName: string;
};

export type MessagesListApiResponse = {
  messages: MessageJson[];
};

export type UnreadCountApiResponse = {
  count: number;
};

export type SendMessageApiResponse = {
  id: string;
  createdAt: string;
};
export type MeApiResponse = {
  id: string;
  clerkUserId: string;
  email: string | null;
  status: string;
  roles: string[];
};