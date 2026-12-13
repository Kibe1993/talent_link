import styles from "./stepper.module.css";

export type StepStatus = "complete" | "current" | "upcoming";

export type Step = {
  label: string;
  status: StepStatus;
};

export type StepperProps = {
  steps: Step[];
  current: number;
};

export function Stepper({ steps }: StepperProps) {
  return (
    <ol className={styles.stepper}>
      {steps.map((step, index) => (
        <li
          key={step.label}
          className={[styles.step, styles[step.status]].filter(Boolean).join(" ")}
          aria-current={step.status === "current" ? "step" : undefined}
        >
          <span className={styles.indicator}>
            {step.status === "complete" ? <span className={styles.check}>✓</span> : index + 1}
          </span>
          <span className={styles.label}>{step.label}</span>
          {index < steps.length - 1 ? <span className={styles.connector} aria-hidden="true" /> : null}
        </li>
      ))}
    </ol>
  );
}