import Button from "../button/Button";
import styles from "./serverError.module.css";

interface ServerErrorProps {
    message: string;
    // Without it there is no Retry button.
    onRetry?: () => void;
}

/** The error of a page that can't load its data, or of a form that can't be sent. */
export default function ServerError({ message, onRetry }: ServerErrorProps) {
    return (
        <div className={styles.serverError} role="alert">
            <span>{message}</span>
            {onRetry && (
                <Button type="button" variant="secondary" onClick={onRetry}>
                    Retry
                </Button>
            )}
        </div>
    );
}
