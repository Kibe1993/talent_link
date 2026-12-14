import { ShieldCheck, ShieldX, Clock, XCircle } from "lucide-react";
import { Badge } from "./badge";


export type VerificationStatus = "unverified" | "pending" | "verified" | "rejected";

export type VerificationBadgeProps = {
  status: VerificationStatus;
};

export function VerificationBadge({ status }: VerificationBadgeProps) {
  if (status === "unverified") {
    return (
      <Badge tone="neutral" icon={ShieldX}>
        Unverified
      </Badge>
    );
  }
  if (status === "verified") {
    return (
      <Badge tone="success" icon={ShieldCheck}>
        Verified
      </Badge>
    );
  }
  if (status === "pending") {
    return (
      <Badge tone="warning" icon={Clock}>
        Pending verification
      </Badge>
    );
  }
  return (
    <Badge tone="danger" icon={XCircle}>
      Verification rejected
    </Badge>
  );
}