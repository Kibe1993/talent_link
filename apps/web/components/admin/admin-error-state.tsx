import Link from "next/link";
import { AlertCircle } from "lucide-react";
import styles from "@/app/admin/page.module.css";

type AdminErrorStateProps = {
  message: string;
  retryHref?: string;
};

export function AdminErrorState({ message, retryHref }: AdminErrorStateProps) {
  return (
    <div className={styles.state}>
      <AlertCircle size={32} aria-hidden="true" />
      <h2>Something went wrong</h2>
      <p>{message}</p>
      {retryHref ? (
        <Link className={styles.signInLink} href={retryHref}>Try again</Link>
      ) : null}
    </div>
  );
}