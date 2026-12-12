import { useEffect, useRef } from "react";

import Button from "../../../../components/button/Button";
import styles from "../../productBacklog.module.css";

interface ProductBacklogHeaderProps {
    focusHeading: boolean;
    onCreateTicket: () => void;
}

export default function ProductBacklogHeader({
    focusHeading,
    onCreateTicket,
}: ProductBacklogHeaderProps) {
    const heading = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        document.title = "Product Backlog | Multi-Team Scrum";
        if (focusHeading) heading.current?.focus();
    }, [focusHeading]);

    return (
        <div className={styles.pageHeader}>
            <div className="page-title">
                <h1 ref={heading} tabIndex={-1}>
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
