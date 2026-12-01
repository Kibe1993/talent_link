import { auth } from "@clerk/nextjs/server";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminTable, type Column } from "@/components/admin/admin-table";
import { AdminActionButton } from "@/components/admin/admin-action-button";
import { AdminModalTrigger } from "@/components/admin/admin-modal-trigger";
import { fetchAdminCategories, createCategory, updateCategory, deleteCategory, AdminApiError } from "@/lib/admin/api";
import type { AdminCategory } from "@/lib/admin/types";
import type { FormField } from "@/components/admin/admin-form-modal";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

const categoryTypeOptions = [
  { value: "industry", label: "Industry" },
  { value: "occupation", label: "Occupation" },
  { value: "skill", label: "Skill" },
];

const createFields: FormField[] = [
  { name: "name", label: "Name", type: "text", required: true },
  { name: "type", label: "Type", type: "select", options: categoryTypeOptions, defaultValue: "industry" },
];

export default async function AdminCategoriesPage() {
  return (
    <AdminAccessGuard>
      <CategoriesContent />
    </AdminAccessGuard>
  );
}

async function CategoriesContent() {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) return <AdminErrorState message="Authentication required." />;

  let categories: AdminCategory[] = [];
  let error: string | null = null;

  try {
    const result = await fetchAdminCategories(token);
    categories = result.items;
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load categories.";
  }

  if (error) return <AdminErrorState message={error} retryHref="/admin/categories" />;

  const columns: Column<AdminCategory>[] = [
    { key: "name", header: "Name", render: (row) => row.name },
    { key: "type", header: "Type", render: (row) => row.type },
    { key: "active", header: "Active", render: (row) => (row.active ? "Yes" : "No") },
  ];

  return (
    <div className={styles.list}>
      <AdminPageHeader
        eyebrow="TALENT LINK / ADMIN"
        title="Categories"
        lead="Manage industries, occupations, and skills."
        actions={
          <AdminModalTrigger
            triggerLabel="Create category"
            title="Create category"
            fields={createFields}
            submitLabel="Create"
            mutation={async (t, values) => {
              await createCategory(t, { name: values.name, type: values.type ?? "industry" });
            }}
          />
        }
      />
      <AdminTable
        columns={columns}
        rows={categories}
        emptyTitle="No categories configured"
        emptyDescription="Create a category to get started."
        actions={(row) => (
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <AdminModalTrigger
              triggerLabel="Edit"
              triggerVariant="soft"
              title="Edit category"
              fields={[
                { name: "name", label: "Name", type: "text", defaultValue: row.name, required: true },
                { name: "type", label: "Type", type: "select", options: categoryTypeOptions, defaultValue: row.type },
              ]}
              submitLabel="Save"
              mutation={async (t, values) => {
                await updateCategory(t, row.id, {
                  name: values.name,
                  type: values.type,
                });
              }}
            />
            <AdminActionButton
              label="Delete"
              variant="danger"
              confirmPrompt="Delete this category?"
              mutation={(t) => deleteCategory(t, row.id)}
            />
          </div>
        )}
      />
    </div>
  );
}