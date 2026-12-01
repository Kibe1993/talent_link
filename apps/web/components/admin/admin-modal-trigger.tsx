"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminFormModal, type FormField } from "./admin-form-modal";
import type { ButtonVariant } from "@/components/ui/button";

type AdminModalTriggerProps = {
  triggerLabel: string;
  triggerVariant?: ButtonVariant;
  title: string;
  fields: FormField[];
  submitLabel?: string;
  mutation: (token: string, values: Record<string, string>) => Promise<void>;
};

export function AdminModalTrigger({
  triggerLabel,
  triggerVariant = "primary",
  title,
  fields,
  submitLabel,
  mutation,
}: AdminModalTriggerProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={triggerVariant} onClick={() => setOpen(true)}>
        {triggerLabel}
      </Button>
      <AdminFormModal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        fields={fields}
        submitLabel={submitLabel}
        mutation={mutation}
      />
    </>
  );
}