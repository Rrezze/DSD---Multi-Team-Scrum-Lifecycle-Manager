import styles from "./loadingSpinner.module.css";

interface LoadingSpinnerProps {
  label?: string;       // Optional text on the side of the spinner
  showLabel?: boolean;  // Optional text visibility toggle, false by default
  overlay?: boolean;    // True: centers it in the screen on a dark background (saving, opening a ticket)
  page?: boolean;       // True: same place without the dark background (loading a page's data)
  quick?: boolean;      // With page: shows after 200 ms instead of 400 (the old data is still on the page)
  inBox?: boolean;      // With page: in the middle of the nearest positioned box, hides the element right after it
}

export default function LoadingSpinner({
  label = "Loading...",
  showLabel = false,
  overlay = false,
  page = false,
  quick = false,
  inBox = false,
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

  if (page) {
    return <div className={`${styles.page} ${quick ? styles.quick : ""} ${inBox ? styles.inBox : ""}`}>{content}</div>;
  }

  return content;
}