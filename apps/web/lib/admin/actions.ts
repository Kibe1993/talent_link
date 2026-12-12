import {
  verifyCandidate,
  suspendCandidate,
  activateCandidate,
  deleteCandidate,
  suspendEmployer,
  activateEmployer,
  deleteEmployer,
  decideVerification,
  refundPayment,
  createPackage,
  updatePackage,
  deletePackage,
  createCategory,
  updateCategory,
  deleteCategory,
} from "./api";

export type AdminAction =
  | { type: "candidate.verify"; id: string }
  | { type: "candidate.suspend"; id: string }
  | { type: "candidate.activate"; id: string }
  | { type: "candidate.delete"; id: string }
  | { type: "employer.suspend"; id: string }
  | { type: "employer.activate"; id: string }
  | { type: "employer.delete"; id: string }
  | { type: "verification.decide"; id: string; decision: string }
  | { type: "payment.refund"; id: string }
  | { type: "package.delete"; id: string }
  | { type: "category.delete"; id: string };

export type AdminFormAction =
  | { type: "package.create" }
  | { type: "package.update"; id: string }
  | { type: "category.create" }
  | { type: "category.update"; id: string };

export async function executeAdminAction(token: string, action: AdminAction, reason?: string): Promise<void> {
  switch (action.type) {
    case "candidate.verify":
      return verifyCandidate(token, action.id);
    case "candidate.suspend":
      return suspendCandidate(token, action.id);
    case "candidate.activate":
      return activateCandidate(token, action.id);
    case "candidate.delete":
      return deleteCandidate(token, action.id);
    case "employer.suspend":
      return suspendEmployer(token, action.id);
    case "employer.activate":
      return activateEmployer(token, action.id);
    case "employer.delete":
      return deleteEmployer(token, action.id);
    case "verification.decide":
      return decideVerification(token, action.id, action.decision, reason);
    case "payment.refund":
      return refundPayment(token, action.id, reason ?? "");
    case "package.delete":
      return deletePackage(token, action.id);
    case "category.delete":
      return deleteCategory(token, action.id);
  }
}

export async function executeAdminFormAction(
  token: string,
  action: AdminFormAction,
  values: Record<string, string>,
): Promise<void> {
  switch (action.type) {
    case "package.create":
      await createPackage(token, {
        name: values.name,
        description: values.description ?? "",
        priceCents: parseInt(values.priceCents, 10),
        currency: values.currency ?? "KES",
        accessDurationDays: parseInt(values.accessDurationDays, 10),
        contactUnlockLimit: parseInt(values.contactUnlockLimit, 10),
        permittedFeatures: values.permittedFeatures
          ? values.permittedFeatures.split("\n").map((f) => f.trim()).filter(Boolean)
          : [],
        packageType: values.packageType ?? "standard",
        active: true,
      });
      return;
    case "package.update":
      await updatePackage(token, action.id, {
        name: values.name,
        description: values.description,
        priceCents: parseInt(values.priceCents, 10),
        currency: values.currency,
        accessDurationDays: parseInt(values.accessDurationDays, 10),
        contactUnlockLimit: parseInt(values.contactUnlockLimit, 10),
        permittedFeatures: values.permittedFeatures
          ? values.permittedFeatures.split("\n").map((f) => f.trim()).filter(Boolean)
          : [],
        packageType: values.packageType,
      });
      return;
    case "category.create":
      await createCategory(token, { name: values.name, type: values.type ?? "industry" });
      return;
    case "category.update":
      await updateCategory(token, action.id, { name: values.name, type: values.type });
      return;
  }
}