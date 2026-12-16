"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import type { ButtonVariant } from "@/components/ui/button";
import { executeAdminAction, type AdminAction } from "@/lib/admin/actions";

type AdminActionButtonProps = {
  label: string;
  variant?: ButtonVariant;
  confirmPrompt?: string;
  requiresReason?: boolean;
  reasonLabel?: string;
  action: AdminAction;
  disabled?: boolean;
  onSuccess?: () => void;
};

export function AdminActionButton({
  label,
  variant = "outline",
  confirmPrompt,
  requiresReason = false,
  reasonLabel = "Reason",
  action,
  disabled = false,
  onSuccess,
}: AdminActionButtonProps) {
  const router = useRouter();
  const { getToken } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleClick() {
    if (confirmPrompt || requiresReason) {
      setError(null);
      setReason("");
      setOpen(true);
      return;
    }
    void execute();
  }

  async function execute() {
    if (requiresReason && !reason.trim()) {
      setError("A reason is required.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) {
        setError("Authentication required. Please sign in again.");
        return;
      }
      await executeAdminAction(token, action, requiresReason ? reason : undefined);
      setOpen(false);
      router.refresh();
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred.");
    } finally {
      setLoading(false);
    }
  }

  if (!confirmPrompt && !requiresReason) {
    return (
      <>
        <Button variant={variant} onClick={handleClick} disabled={disabled || loading} loading={loading}>
          {label}
        </Button>
        {error ? (
          <span style={{ color: "var(--color-danger, #c00)", fontSize: "var(--font-size-sm, 0.75rem)", display: "block", marginTop: "0.25rem" }}>
            {error}
          </span>
        ) : null}
      </>
    );
  }

  return (
    <>
      <Button variant={variant} onClick={handleClick} disabled={disabled || loading}>
        {label}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={confirmPrompt ?? label}>
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {requiresReason ? (
            <Input
              label={reasonLabel}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          ) : null}
          {error ? <p style={{ color: "var(--color-text-body)", fontSize: "var(--font-size-sm)" }}>{error}</p> : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={loading}>Cancel</Button>
            <Button variant={variant} onClick={() => void execute()} loading={loading}>Confirm</Button>
          </div>
        </div>
      </Modal>
    </>
  );
}