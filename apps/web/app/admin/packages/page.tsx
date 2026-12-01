import { auth } from "@clerk/nextjs/server";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminTable, type Column } from "@/components/admin/admin-table";
import { AdminActionButton } from "@/components/admin/admin-action-button";
import { AdminModalTrigger } from "@/components/admin/admin-modal-trigger";
import { fetchAdminPackages, createPackage, updatePackage, deletePackage, AdminApiError } from "@/lib/admin/api";
import type { AdminPackage } from "@/lib/admin/types";
import type { FormField } from "@/components/admin/admin-form-modal";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

const packageTypeOptions = [
  { value: "starter", label: "Starter" },
  { value: "standard", label: "Standard" },
  { value: "premium", label: "Premium" },
  { value: "enterprise", label: "Enterprise" },
];

const currencyOptions = [
  { value: "KES", label: "KES" },
  { value: "USD", label: "USD" },
];

const createFields: FormField[] = [
  { name: "name", label: "Name", type: "text", required: true },
  { name: "priceCents", label: "Price (cents)", type: "number", required: true },
  { name: "currency", label: "Currency", type: "select", options: currencyOptions, defaultValue: "KES" },
  { name: "accessDurationDays", label: "Duration (days)", type: "number", required: true },
  { name: "contactUnlockLimit", label: "Unlock limit (-1 = unlimited)", type: "number", defaultValue: "-1" },
  { name: "packageType", label: "Type", type: "select", options: packageTypeOptions, defaultValue: "standard" },
  { name: "description", label: "Description", type: "textarea" },
  { name: "permittedFeatures", label: "Features (one per line)", type: "textarea" },
];

export default async function AdminPackagesPage() {
  return (
    <AdminAccessGuard>
      <PackagesContent />
    </AdminAccessGuard>
  );
}

async function PackagesContent() {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) return <AdminErrorState message="Authentication required." />;

  let packages: AdminPackage[] = [];
  let error: string | null = null;

  try {
    const result = await fetchAdminPackages(token);
    packages = result.items;
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load packages.";
  }

  if (error) return <AdminErrorState message={error} retryHref="/admin/packages" />;

  const columns: Column<AdminPackage>[] = [
    { key: "name", header: "Name", render: (row) => row.name },
    { key: "type", header: "Type", render: (row) => row.packageType },
    { key: "price", header: "Price", render: (row) => `${(row.priceCents / 100).toFixed(2)} ${row.currency}` },
    { key: "duration", header: "Duration", render: (row) => `${row.accessDurationDays} days` },
    { key: "unlocks", header: "Unlock limit", render: (row) => (row.contactUnlockLimit === -1 ? "Unlimited" : String(row.contactUnlockLimit)) },
    { key: "features", header: "Features", render: (row) => String(row.permittedFeatures.length) },
    { key: "active", header: "Active", render: (row) => (row.active ? "Yes" : "No") },
  ];

  return (
    <div className={styles.list}>
      <AdminPageHeader
        eyebrow="TALENT LINK / ADMIN"
        title="Packages"
        lead="Manage pricing packages. One-time payments only — no recurring billing."
        actions={
          <AdminModalTrigger
            triggerLabel="Create package"
            title="Create package"
            fields={createFields}
            submitLabel="Create"
            mutation={async (t, values) => {
              await createPackage(t, {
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
            }}
          />
        }
      />
      <AdminTable
        columns={columns}
        rows={packages}
        emptyTitle="No packages configured"
        emptyDescription="Create a package to get started."
        actions={(row) => (
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <AdminModalTrigger
              triggerLabel="Edit"
              triggerVariant="soft"
              title="Edit package"
              fields={[
                { name: "name", label: "Name", type: "text", defaultValue: row.name, required: true },
                { name: "priceCents", label: "Price (cents)", type: "number", defaultValue: String(row.priceCents), required: true },
                { name: "currency", label: "Currency", type: "select", options: currencyOptions, defaultValue: row.currency },
                { name: "accessDurationDays", label: "Duration (days)", type: "number", defaultValue: String(row.accessDurationDays), required: true },
                { name: "contactUnlockLimit", label: "Unlock limit (-1 = unlimited)", type: "number", defaultValue: String(row.contactUnlockLimit) },
                { name: "packageType", label: "Type", type: "select", options: packageTypeOptions, defaultValue: row.packageType },
                { name: "description", label: "Description", type: "textarea", defaultValue: row.description },
                { name: "permittedFeatures", label: "Features (one per line)", type: "textarea", defaultValue: row.permittedFeatures.join("\n") },
              ]}
              submitLabel="Save"
              mutation={async (t, values) => {
                await updatePackage(t, row.id, {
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
              }}
            />
            <AdminActionButton
              label="Delete"
              variant="danger"
              confirmPrompt="Delete this package? This will not affect active entitlements."
              mutation={(t) => deletePackage(t, row.id)}
            />
          </div>
        )}
      />
    </div>
  );
}