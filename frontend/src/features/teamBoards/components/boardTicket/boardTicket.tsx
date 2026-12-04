import { GripVerticalIcon, ShareIcon } from "../../../../components/icons/Icons";
import type { BoardTicket } from "../../teamBoardsTypes";
import { truncateBacklogTitle } from "../../../productBacklog/productBacklogUtils";
import styles from "./boardTicket.module.css";

interface BoardTicketProps {
    ticket: BoardTicket;
    currentUserId: number | null;
    onSelect: (ticket: BoardTicket) => void;
    onDragStart: (ticketId: number) => void;
    canMove: boolean;
}

function getAssignmentTooltip(ticket: BoardTicket): string | undefined {
    const entries: string[] = [];
    const maxEntries = 7;
    const entryCount = Math.max(ticket.assigneeNames.length, ticket.teamNames.length);

    for (let index = 0; index < entryCount && entries.length < maxEntries; index += 1) {
        if (ticket.assigneeNames[index]) {
            entries.push(ticket.assigneeNames[index]);
        }
        // if (ticket.teamNames[index] && entries.length < maxEntries) {
        //     entries.push(`Team: ${ticket.teamNames[index]}`);
        // }
    }

    return entries.length > 1 ? entries.join("\n") : undefined;
}

export default function BoardTicketCard({
    ticket,
    currentUserId,
    onSelect,
    onDragStart,
    canMove,
}: BoardTicketProps) {
    const isUnassigned = ticket.assigneeIds.length === 0;
    const hasMultipleAssignments =
        ticket.assigneeIds.length > 1 || ticket.teamIds.length > 1;
    const isCurrentUserAssigned =
        currentUserId !== null && ticket.assigneeIds.includes(currentUserId);
    const assignmentCount = ticket.assigneeIds.length; //+ ticket.teamIds.length;
    const initials = (ticket.assigneeNames[0] ?? "")
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
    const assignmentState = isUnassigned
        ? "unassigned"
        : isCurrentUserAssigned
            ? "current-user"
            : "assigned";
    const avatarClass = isUnassigned
        ? styles.unassigned
        : isCurrentUserAssigned
            ? styles.currentUser
            : styles.assigned;
    const avatarLabel = isUnassigned
        ? "Unassigned"
        : hasMultipleAssignments
            ? `${assignmentCount} assignments`
            : `Assigned to ${ticket.assigneeNames[0]}`;

    return (
        <button
            type="button"
            className={`${styles.card} ${!canMove ? styles.cannotMove : ""}`}
            data-assignment-state={assignmentState}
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
                    <span
                        className={`${styles.avatar} ${avatarClass}`}
                        aria-label={avatarLabel}
                        data-assignment-state={assignmentState}
                        title={hasMultipleAssignments
                            ? getAssignmentTooltip(ticket)
                            : undefined}
                    >
                        {isUnassigned
                            ? "-"
                            : hasMultipleAssignments
                                ? assignmentCount
                                : initials}
                    </span>
                    {/* <span>{isUnassigned ? "Unassigned" : (hasMultipleAssignments ? "Multiple" : ticket.assignee)}</span> */}
                    <span>{!hasMultipleAssignments && !isUnassigned ? truncateBacklogTitle(ticket.assignee, 20) : ""}</span>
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
