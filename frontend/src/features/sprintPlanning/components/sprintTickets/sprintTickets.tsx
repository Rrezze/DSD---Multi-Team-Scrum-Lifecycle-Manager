import type { DragEvent } from "react";

import type { BacklogTicket } from "../../../productBacklog/productBacklogTypes";
import { truncateBacklogTitle } from "../../../productBacklog/productBacklogUtils";
import type { PlanningTeam } from "../../sprintPlanningTypes";
import styles from "./sprintTickets.module.css";

interface SprintTicketsProps {
    ticket: BacklogTicket;
    teams?: PlanningTeam[];
    variant?: "sprint" | "backlog";
    onRemove?: () => void;
    onAdd?: () => void;
    isRecentlyAdded?: boolean;
    canDrag?: boolean;
}

export function SprintTickets({
    ticket,
    teams = [],
    variant = "sprint",
    onRemove,
    onAdd,
    isRecentlyAdded = false,
    canDrag = true,
}: SprintTicketsProps) {
    const handleDragStart = (event: DragEvent<HTMLElement>) => {
        if (!canDrag) return;
        event.dataTransfer.setData("text/plain", String(ticket.id));
        event.dataTransfer.effectAllowed = "move";
    };

    return (
        <article
            className={`${styles.ticketCard} ${variant === "backlog" ? styles.backlogTicket : ""} ${isRecentlyAdded ? styles.newlyAdded : ""}`}
            draggable={canDrag}
            onDragStart={canDrag ? handleDragStart : undefined}
        >
            {canDrag && <span className={styles.dragGrip} aria-hidden="true">⠿</span>}
            <div className={styles.ticketContent}>
                <div className={styles.ticketTitleRow}>
                    <span className={`${styles.typeBadge} ${styles[ticket.type.toLowerCase()]}`}>
                        {ticket.type}
                    </span>
                    <h3
                        title={variant === "backlog" ? ticket.title : undefined}
                        aria-label={variant === "backlog" ? ticket.title : undefined}
                    >
                        {variant === "backlog"
                            ? truncateBacklogTitle(ticket.title)
                            : ticket.title}
                    </h3>
                </div>
                <div className={styles.ticketMeta}>
                    <span>#{ticket.id}</span>
                    {teams.map((team) => <span key={team.id}>{team.name}</span>)}
                    <span className={styles.statusBadge}>
                        {ticket.status.replace(/_/g, " ")}
                    </span>
                </div>
            </div>
            <strong className={styles.ticketPoints}>
                {ticket.estimate_points} pts
            </strong>
            {onRemove && (
                <button
                    type="button"
                    className={styles.removeButton}
                    onClick={onRemove}
                    aria-label={`Remove ${ticket.title} from sprint`}
                    title="Return to backlog"
                >
                    ×
                </button>
            )}
            {onAdd && (
                <button
                    type="button"
                    className={styles.addButton}
                    onClick={onAdd}
                    aria-label={`Add ${ticket.title} to sprint`}
                >
                    + Add
                </button>
            )}
        </article>
    );
}
