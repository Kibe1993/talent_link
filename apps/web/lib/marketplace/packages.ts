import { planAmounts, planContactUnlockLimit, planDays } from "./payments";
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

const packageNames: Record<PlanId, string> = {
  bronze: "Bronze",
  silver: "Silver",
  gold: "Gold",
};

const employerFeatures: Record<PlanId, string[]> = {
  bronze: [
    "View basic profiles",
    "Save candidates",
    "Contact up to 5",
  ],
  silver: [
    "View detailed profiles",
    "Save candidates",
    "Contact up to 20",
    "Priority support",
  ],
  gold: [
    "View detailed profiles",
    "Save candidates",
    "Unlimited contacts",
    "Featured posting",
    "Dedicated support",
  ],
};

function envEmployerPackages(): Package[] {
  return (Object.keys(planAmounts) as PlanId[]).map((planId) => ({
    id: `employer-${planId}`,
    name: packageNames[planId],
    priceKes: planAmounts[planId],
    accessDurationDays: planDays[planId],
    contactUnlockLimit: planContactUnlockLimit[planId],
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