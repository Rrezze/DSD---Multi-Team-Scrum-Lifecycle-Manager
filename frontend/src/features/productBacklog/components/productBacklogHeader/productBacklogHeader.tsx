import { useEffect, type RefObject } from "react";

import Button from "../../../../components/button/Button";
import styles from "../../productBacklog.module.css";

interface ProductBacklogHeaderProps {
    headingRef: RefObject<HTMLHeadingElement | null>;
    focusHeading: boolean;
    onCreateTicket: () => void;
}

export default function ProductBacklogHeader({
    headingRef,
    focusHeading,
    onCreateTicket,
}: ProductBacklogHeaderProps) {
    useEffect(() => {
        document.title = "Product Backlog | Multi-Team Scrum";
        if (focusHeading) headingRef.current?.focus();
    }, [focusHeading, headingRef]);

    return (
        <div className={styles.pageHeader}>
            <div className="page-title">
                <h1 ref={headingRef} tabIndex={-1}>
                    Product Backlog
                </h1>
                <p className="page-description">
                    Manage and organize your product backlog tickets.
                </p>
            </div>

            <Button type="button" onClick={onCreateTicket}>
                + Create Ticket
            </Button>
        </div>
    );
}
