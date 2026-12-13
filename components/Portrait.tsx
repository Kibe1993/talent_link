import Image from "next/image";
import styles from "./Portrait.module.css";

const hues = [210, 152, 24, 262, 340];

export function Portrait({ name, photoUrl, alt, size = "card" }: { name: string; photoUrl: string | null; alt: string; size?: "card" | "profile" }) {
  if (photoUrl) {
    const dimension = size === "profile" ? 148 : 72;
    const isCloudinary = photoUrl.includes("res.cloudinary.com");
    return (
      <Image
        className={size === "profile" ? styles.profile : styles.card}
        src={photoUrl}
        alt={alt}
        width={dimension}
        height={dimension}
        unoptimized={!isCloudinary}
      />
    );
  }
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  const hue = hues[name.length % hues.length];
  return (
    <span className={size === "profile" ? styles.profile : styles.card} style={{ background: `hsl(${hue} 42% 32%)` }} role="img" aria-label={alt}>
      {initials}
    </span>
  );
}
