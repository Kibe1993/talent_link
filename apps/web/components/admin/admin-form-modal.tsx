"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { SelectOption } from "@/components/ui/select";
import { executeAdminFormAction, type AdminFormAction } from "@/lib/admin/actions";
import styles from "./admin-form-modal.module.css";

export type FormField = {
  name: string;
  label: string;
  type: "text" | "number" | "select" | "textarea";
  options?: SelectOption[];
  defaultValue?: string;
  required?: boolean;
};

type AdminFormModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  fields: FormField[];
  submitLabel?: string;
  action: AdminFormAction;
};

export function AdminFormModal({ open, onClose, title, fields, submitLabel = "Save", action }: AdminFormModalProps) {
  const router = useRouter();
  const { getToken } = useAuth();
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleClose() {
    setError(null);
    setValues({});
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) {
        setError("Authentication required. Please sign in again.");
        return;
      }
      await executeAdminFormAction(token, action, values);
      handleClose();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred.");
    } finally {
      setLoading(false);
    }
  }

  const renderedFields: ReactNode = fields.map((field) => {
    const value = values[field.name] ?? field.defaultValue ?? "";
    function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
      setValues((prev) => ({ ...prev, [field.name]: e.target.value }));
    }
    if (field.type === "select") {
      return (
        <div key={field.name} className={styles.row}>
          <Select
            label={field.label}
            options={field.options}
            defaultValue={value}
            required={field.required}
            onChange={handleChange}
          />
        </div>
      );
    }
    if (field.type === "textarea") {
      return (
        <div key={field.name} className={styles.row}>
          <Textarea
            label={field.label}
            defaultValue={value}
            required={field.required}
            onChange={handleChange}
          />
        </div>
      );
    }
    return (
      <div key={field.name} className={styles.row}>
        <Input
          label={field.label}
          type={field.type === "number" ? "number" : "text"}
          defaultValue={value}
          required={field.required}
          onChange={handleChange}
        />
      </div>
    );
  });

  return (
    <Modal open={open} onClose={handleClose} title={title}>
      <form className={styles.form} onSubmit={handleSubmit}>
        {renderedFields}
        {error ? <p className={styles.error}>{error}</p> : null}
        <div className={styles.actions}>
          <Button type="button" variant="outline" onClick={handleClose} disabled={loading}>Cancel</Button>
          <Button type="submit" variant="primary" loading={loading}>{submitLabel}</Button>
        </div>
      </form>
    </Modal>
  );
}