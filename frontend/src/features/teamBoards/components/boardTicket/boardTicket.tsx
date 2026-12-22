import TicketCard, {
    getTicketCardPriorityClass,
    TicketCardTitle,
    ticketCardStyles,
} from "../../../../components/ticketCard/ticketCard";
import { ArrowForwardIcon, GripVerticalIcon, RepeatIcon } from "../../../../components/icons/Icons";
import type { BoardTicket } from "../../teamBoardsTypes";
import { truncateBacklogTitle } from "../../../productBacklog/productBacklogUtils";
import { formatLabel } from "../../../../utils/stringUtils";
import styles from "./boardTicket.module.css";

interface BoardTicketProps {
    ticket: BoardTicket;
    currentUserId: number | null;
    onSelect: (ticket: BoardTicket) => void;
    onDragStart: (ticketId: number) => void;
    canMove: boolean;
    // set for a ticket that left a finished sprint unfinished
    movedToLabel?: string | null;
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
    movedToLabel = null,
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
        <TicketCard
            as="button"
            className={[
                !canMove ? styles.cannotMove : "",
                movedToLabel ? styles.fromHistory : "",
            ].filter(Boolean).join(" ") || undefined}
            assignmentState={assignmentState}
            draggable={canMove}
            onClick={() => onSelect(ticket)}
            onDragStart={canMove ? () => onDragStart(ticket.id) : undefined}
            ariaLabel={`#${ticket.id} ${ticket.title}, ${
                ticket.estimatePoints === null
                    ? "not estimated"
                    : `${ticket.estimatePoints} points`
            }${movedToLabel ? `, ${movedToLabel.toLowerCase()}` : ""}`}
        >
            <span className={ticketCardStyles.cardTop}>
                <span className={`${ticketCardStyles.typeBadge} ${styles[ticket.type.toLowerCase()]}`}>
                    {ticket.type}
                </span>
                {ticket.priority_level ? (
                    <span
                        className={`${ticketCardStyles.priorityBadge} ${getTicketCardPriorityClass(ticket.priority_level)}`}
                    >
                        {formatLabel(ticket.priority_level)}
                    </span>
                ) : "-"}
                <span className={ticketCardStyles.ticketId}>#{ticket.id}</span>
                {canMove && (
                    <span className={styles.dragIcon} aria-hidden="true">
                        <GripVerticalIcon size={15} />
                    </span>
                )}
            </span>

            <TicketCardTitle
                title={ticket.title}
                className={movedToLabel ? styles.historyTitle : undefined}
            />

            {movedToLabel ? (
                <span className={styles.movedTo}>
                    <ArrowForwardIcon size={13} />
                    {movedToLabel}
                </span>
            ) : ticket.carriedOverCount > 0 && (
                <span
                    className={styles.carriedOver}
                    title={`Not finished in ${ticket.carriedOverCount} earlier ${ticket.carriedOverCount === 1 ? "sprint" : "sprints"}`}
                >
                    <RepeatIcon size={12} />
                    {ticket.carriedOverCount === 1
                        ? "Carried over"
                        : `Carried over ×${ticket.carriedOverCount}`}
                </span>
            )}

            <span className={ticketCardStyles.cardFooter}>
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
                <strong className={ticketCardStyles.points}>
                    {ticket.estimatePoints === null
                        ? "Not estimated"
                        : `${ticket.estimatePoints} pts`}
                </strong>
            </span>
        </TicketCard>
    );
}
