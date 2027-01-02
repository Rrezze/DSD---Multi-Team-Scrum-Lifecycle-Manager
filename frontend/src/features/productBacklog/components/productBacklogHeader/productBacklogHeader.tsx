import { useEffect, useState, type RefObject } from "react";

import Button from "../../../../components/button/Button";
import { RefreshIcon } from "../../../../components/icons/Icons";
import styles from "../../productBacklog.module.css";

interface ProductBacklogHeaderProps {
    headingRef: RefObject<HTMLHeadingElement | null>;
    focusHeading: boolean;
    archiveMode: boolean;
    onToggleArchive: () => void;
    isRefreshing: boolean;
    onRefresh: () => void;
    onCreateTicket: () => void;
}

export default function ProductBacklogHeader({
    headingRef,
    focusHeading,
    archiveMode,
    onToggleArchive,
    isRefreshing,
    onRefresh,
    onCreateTicket,
}: ProductBacklogHeaderProps) {
    // The icon always finishes its turn, so a fast refresh is visible too
    const [isTurning, setIsTurning] = useState(false);

    useEffect(() => {
        document.title = `${archiveMode ? "Archive" : "Product Backlog"} | Multi-Team Scrum`;
        if (focusHeading) headingRef.current?.focus();
    }, [archiveMode, focusHeading, headingRef]);

    return (
        <div className={styles.pageHeader}>
            <div className="page-title">
                <div className={styles.titleRow}>
                    <h1 ref={headingRef} tabIndex={-1}>
                        {archiveMode ? "Archive" : "Product Backlog"}
                    </h1>
                    <button
                        type="button"
                        className={`${styles.refreshButton} ${isTurning ? styles.turning : ""}`}
                        aria-label="Refresh tickets"
                        title="Refresh tickets"
                        disabled={isRefreshing}
                        onClick={() => {
                            setIsTurning(true);
                            onRefresh();
                        }}
                        onAnimationIteration={() => {
                            if (!isRefreshing) setIsTurning(false);
                        }}
                    >
                        <RefreshIcon size={18} />
                    </button>
                </div>
                <p className="page-description">
                    {archiveMode
                        ? "Browse completed product backlog tickets."
                        : "Manage and organize your product backlog tickets."}
                </p>
            </div>

            <div className={styles.headerActions}>
                <Button
                    type="button"
                    variant="secondary"
                    onClick={onToggleArchive}
                >
                    {archiveMode ? "Product Backlog" : "Archive"}
                </Button>
                {!archiveMode && (
                    <Button type="button" onClick={onCreateTicket}>
                        + Create Ticket
                    </Button>
                )}
            </div>
        </div>
    );
}
