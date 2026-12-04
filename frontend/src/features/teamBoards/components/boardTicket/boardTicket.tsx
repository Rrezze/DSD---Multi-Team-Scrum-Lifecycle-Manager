import { GripVerticalIcon, ShareIcon } from "../../../../components/icons/Icons";
import type { BoardTicket } from "../../teamBoardsTypes";
import { truncateBacklogTitle } from "../../../productBacklog/productBacklogUtils";
import styles from "./boardTicket.module.css";

interface BoardTicketProps {
    ticket: BoardTicket;
    onSelect: (ticket: BoardTicket) => void;
    onDragStart: (ticketId: number) => void;
    canMove: boolean;
}

export default function BoardTicketCard({
    ticket,
    onSelect,
    onDragStart,
    canMove,
}: BoardTicketProps) {
    const initials = (ticket.assigneeNames[0] ?? "Unassigned")
        .split(/\s+/)
        .map((part) => part[0])
        .join("");

    return (
        <button
            type="button"
            className={`${styles.card} ${!canMove ? styles.cannotMove : ""}`}
            draggable={canMove}
            onClick={() => onSelect(ticket)}
            onDragStart={canMove ? () => onDragStart(ticket.id) : undefined}
            aria-label={`#${ticket.id} ${ticket.title}, ${
                ticket.estimatePoints === null
                    ? "not estimated"
                    : `${ticket.estimatePoints} points`
            }`}
        >
            <span className={styles.cardTop}>
                <span className={`${styles.typeBadge} ${styles[ticket.type.toLowerCase()]}`}>
                    {ticket.type}
                </span>
                <span className={styles.ticketId}>#{ticket.id}</span>
                {ticket.teamNames.length > 1 && (
                    <span
                        className={styles.sharedIcon}
                        aria-label="Shared with multiple teams"
                        title={`Shared with ${ticket.teamNames.join(" and ")}`}
                    >
                        <ShareIcon size={14} />
                    </span>
                )}
                {canMove && (
                    <span className={styles.dragIcon} aria-hidden="true">
                        <GripVerticalIcon size={15} />
                    </span>
                )}
            </span>

            <span className={styles.title} title={ticket.title}>
                {truncateBacklogTitle(ticket.title)}
            </span>

            <span className={styles.cardFooter}>
                <span className={styles.assignee}>
                    <span className={styles.avatar} aria-hidden="true">
                        {initials}
                    </span>
                    <span>{ticket.assignee}</span>
                </span>
                <strong className={styles.points}>
                    {ticket.estimatePoints === null
                        ? "Not estimated"
                        : `${ticket.estimatePoints} pts`}
                </strong>
            </span>
        </button>
    );
}
