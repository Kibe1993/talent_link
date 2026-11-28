import { planAmounts, planDays } from "./payments";
import type { PlanId } from "./types";

export type PackageType = "employer-access" | "candidate-screening";

export type Package = {
  id: string;
  name: string;
  priceKes: number;
  accessDurationDays: number;
  contactUnlockLimit: number;
  permittedFeatures: string[];
  packageType: PackageType;
  active: boolean;
};

export type PackageGroup = {
  packageType: PackageType;
  packages: Package[];
};

const employerFeatures: Record<PlanId, string[]> = {
  monthly: [
    "Full candidate profile access",
    "Unlimited contact unlocks",
    "Saved candidate lists",
    "Job posting",
  ],
  annual: [
    "Full candidate profile access",
    "Unlimited contact unlocks",
    "Saved candidate lists",
    "Job posting",
    "Priority support",
  ],
};

function envEmployerPackages(): Package[] {
  return (Object.keys(planAmounts) as PlanId[]).map((planId) => ({
    id: `employer-${planId}`,
    name: planId === "monthly" ? "Monthly Access" : "Annual Access",
    priceKes: planAmounts[planId],
    accessDurationDays: planDays[planId],
    contactUnlockLimit: -1,
    permittedFeatures: employerFeatures[planId],
    packageType: "employer-access",
    active: true,
  }));
}

export async function listPackages(): Promise<Package[]> {
  const apiBase = process.env.MARKETPLACE_API_BASE_URL;
  if (apiBase) {
    try {
      const res = await fetch(`${apiBase}/v1/packages`, { next: { revalidate: 300 } });
      if (res.ok) {
        const data = (await res.json()) as Package[];
        if (Array.isArray(data) && data.length > 0) {
          return data.filter((pkg) => pkg.active);
        }
      }
    } catch {
      // fall through to env fallback
    }
  }
  return envEmployerPackages();
}

export async function listPackageGroups(): Promise<PackageGroup[]> {
  const packages = await listPackages();
  const groups: PackageGroup[] = [
    { packageType: "employer-access", packages: [] },
    { packageType: "candidate-screening", packages: [] },
  ];
  for (const pkg of packages) {
    const group = groups.find((g) => g.packageType === pkg.packageType);
    if (group) {
      group.packages.push(pkg);
    }
  }
  return groups;
}