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
  const href = `/auth/${account}`;
  return (
    <Link className={className} href={href}>
      {children}
    </Link>
  );
}
