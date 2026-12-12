import { useEffect, useRef, useState } from "react";

import styles from "./notification.module.css";
import { CloseIcon } from "../icons/Icons";

const NOTIFICATION_DURATION_MS = 5_000;

interface NotificationProps {
    type: "success" | "error" | "warning" | "info";
    message: string;
    // How long it stays before closing by itself. Default: 5 seconds.
    durationMs?: number;
}

export default function Notification({
    type,
    message,
    durationMs = NOTIFICATION_DURATION_MS
}: NotificationProps) {
    const notificationKey = JSON.stringify([type, message]);
    const [visibility, setVisibility] = useState(() => ({
        key: notificationKey,
        isVisible: Boolean(message),
    }));
    const dismissalTimer = useRef<number | null>(null);
    const isVisible =
        Boolean(message) &&
        (visibility.key !== notificationKey || visibility.isVisible);

    useEffect(() => {
        if (dismissalTimer.current !== null) {
            window.clearTimeout(dismissalTimer.current);
            dismissalTimer.current = null;
        }

        if (!message) {
            setVisibility({ key: notificationKey, isVisible: false });
            return;
        }

        setVisibility((current) =>
            current.key === notificationKey && current.isVisible
                ? current
                : { key: notificationKey, isVisible: true }
        );

        const timeoutId = window.setTimeout(() => {
            dismissalTimer.current = null;
            setVisibility((current) =>
                current.key === notificationKey
                    ? { key: notificationKey, isVisible: false }
                    : current
            );
        }, durationMs);
        dismissalTimer.current = timeoutId;

        return () => {
            window.clearTimeout(timeoutId);
            if (dismissalTimer.current === timeoutId) {
                dismissalTimer.current = null;
            }
        };
    }, [message, notificationKey, durationMs]);

    if (!message || !isVisible) return null;

    const handleDismiss = () => {
        if (dismissalTimer.current !== null) {
            window.clearTimeout(dismissalTimer.current);
            dismissalTimer.current = null;
        }
        setVisibility({ key: notificationKey, isVisible: false });
    };

    return (
        <div
            role={type === "error" ? "alert" : "status"}
            className={`${styles.notification} ${styles.bottomCenter} ${styles[type]}`}
        >
            {message}
            <button
                type="button"
                className={styles.closeButton}
                aria-label="Close notification"
                onClick={handleDismiss}
            >
                <CloseIcon size={16} />
            </button>
        </div>
    );
}