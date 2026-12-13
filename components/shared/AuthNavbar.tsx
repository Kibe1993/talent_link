import Link from "next/link";
import { Logo } from "./Logo";
import styles from "./AuthNavbar.module.css";

type AuthNavbarProps = {
  loginHref?: string;
};

export function AuthNavbar({ loginHref = "/sign-in" }: AuthNavbarProps) {
  return (
    <header className={styles.bar}>
      <div className={styles.inner}>
        <Logo />
        <p className={styles.prompt}>
          Already have an account?
          <Link className={styles.login} href={loginHref}>Login</Link>
        </p>
      </div>
    </header>
  );
}
