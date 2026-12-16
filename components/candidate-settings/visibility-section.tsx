import { VisibilityToggle } from "@/components/ui/visibility-toggle";
import styles from "./sections.module.css";

export type VisibilitySectionProps = {
  currentVisibility: "visible" | "hidden";
  profileStatus: string;
  daysSinceUpdate: number | null;
  isStale: boolean;
};

export function VisibilitySection({ currentVisibility, profileStatus, daysSinceUpdate, isStale }: VisibilitySectionProps) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Profile visibility</h2>
      <p className={styles.sectionDescription}>
        Control whether employers can find your profile in search results.
      </p>
      <VisibilityToggle
        currentVisibility={currentVisibility}
        profileStatus={profileStatus}
        daysSinceUpdate={daysSinceUpdate}
        isStale={isStale}
      />
    </section>
  );
}