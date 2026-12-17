import styles from "./loadingSpinner.module.css";

interface LoadingSpinnerProps {
  label?: string;       // Optional text on the side of the spinner
  showLabel?: boolean;  // Optional text visibility toggle, false by default
  overlay?: boolean;    // True: centers it in the screen; False: inline;
}

export default function LoadingSpinner({
  label = "Loading...",
  showLabel = false,
  overlay = false,
}: LoadingSpinnerProps) {
  const content = (
    <span className={styles.wrapper} role="status" aria-live="polite">
      <span className={styles.spinner} aria-hidden="true" />
      <span className={showLabel ? undefined : styles.srOnly}>
        {label}
      </span>
    </span>
  );

  if (overlay) {
    return <div className={styles.overlay}>{content}</div>;
  }

  return content;
}