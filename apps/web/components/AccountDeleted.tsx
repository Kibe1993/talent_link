import { SignOutButton } from "@clerk/nextjs";
import shell from "@/components/shell.module.css";

export function AccountDeleted() {
  return (
    <div className={shell.page}>
      <h1 className={shell.title}>Account deleted</h1>
      <p className={shell.lead}>
        Your account has been deleted and can no longer be accessed. If you believe this is an error, please contact support.
      </p>
      <div className={shell.panel}>
        <SignOutButton />
      </div>
    </div>
  );
}