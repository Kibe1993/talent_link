"use client";

import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/modal";
import type { ReactNode } from "react";

export function ProfileModalWrapper({
  title,
  children,
  size = "lg",
}: {
  title: string;
  children: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const router = useRouter();
  return (
    <Modal open={true} onClose={() => router.push("/profile")} title={title} size={size}>
      {children}
    </Modal>
  );
}