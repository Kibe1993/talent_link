"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminFormModal, type FormField } from "./admin-form-modal";
import type { ButtonVariant } from "@/components/ui/button";
import type { AdminFormAction } from "@/lib/admin/actions";

type AdminModalTriggerProps = {
  triggerLabel: string;
  triggerVariant?: ButtonVariant;
  title: string;
  fields: FormField[];
  submitLabel?: string;
  action: AdminFormAction;
};

export function AdminModalTrigger({
  triggerLabel,
  triggerVariant = "primary",
  title,
  fields,
  submitLabel,
  action,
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
        action={action}
      />
    </>
  );
}