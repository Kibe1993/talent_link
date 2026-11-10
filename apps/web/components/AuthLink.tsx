import Link from "next/link";

export function AuthLink({
  mode,
  role,
  className,
  children,
}: {
  mode: "sign-in" | "sign-up";
  role?: "candidate" | "employer";
  href?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const account = role === "employer" ? "employer" : "candidate";
  const href = mode === "sign-in" ? `/sign-in/${account}` : `/get-started/${account}`;
  return (
    <Link className={className} href={href}>
      {children}
    </Link>
  );
}
