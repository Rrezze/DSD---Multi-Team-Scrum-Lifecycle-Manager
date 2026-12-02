import * as React from "react";

import {
    DndContext,
    DragOverlay,
    closestCenter,
    pointerWithin,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    type CollisionDetection,
    type DragEndEvent,
    type DragStartEvent,
} from "@dnd-kit/core";

import {
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
    sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";

import { CSS } from "@dnd-kit/utilities";

import type { BacklogTicket } from "../../productBacklogTypes";
import { reorderBacklogTicket } from "../../productBacklogApi";
import {
    getBacklogDropPlacement,
    truncateBacklogTitle,
} from "../../productBacklogUtils";

import Notification from "../../../../components/notification/notification";
import { GripVerticalIcon } from "../../../../components/icons/Icons";
import type { ApiTeam } from "../../../teams/teamsTypes";

import styles from "./productBacklogTable.module.css";

const pointerAwareCollisionDetection: CollisionDetection = (args) => {
    const pointerCollisions = pointerWithin(args).filter(
        (collision) => collision.id !== args.active.id
    );
    if (pointerCollisions.length > 0) {
        return pointerCollisions;
    }

    return closestCenter(args).filter(
        (collision) => collision.id !== args.active.id
    );
};

function getPointerY(event: DragEndEvent): number | null {
    const activatorEvent = event.activatorEvent;
    if (
        "clientY" in activatorEvent &&
        typeof activatorEvent.clientY === "number"
    ) {
        return activatorEvent.clientY + event.delta.y;
    }

    return null;
}

interface ProductBacklogTableProps {
    tickets: BacklogTicket[];
    canReorder: boolean;
    parentTickets: BacklogTicket[];
    teams: ApiTeam[];
    onTicketClick: (ticket: BacklogTicket) => void;
}

interface SortableTicketRowProps {
    ticket: BacklogTicket;
    canReorder: boolean;
    parentTickets: BacklogTicket[];
    teams: ApiTeam[];
    onTicketClick: (ticket: BacklogTicket) => void;
}
/**
 * A single sortable ticket row.
 */
function SortableTicketRow({
    ticket,
    canReorder,
    parentTickets,
    teams,
    onTicketClick,
}: SortableTicketRowProps) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({
        id: ticket.id,
        disabled: !canReorder,
    });

    const rowStyle: React.CSSProperties = {
        transform: CSS.Translate.toString(
            transform ? { ...transform, x: 0 } : null
        ),
        transition,
        opacity: isDragging ? 0.3 : 1,
    };

    return (
        <tr
            ref={setNodeRef}
            style={rowStyle}
            className={styles.clickableRow}
            onClick={() => onTicketClick(ticket)}>
            {/* Ticket ID and drag handle */}
            <td>
                <div className={styles.ticketNumberCell}>
                    <span className={styles.ticketNumber}>
                        #{ticket.id}
                    </span>

                    {canReorder && (
                        <button
                            type="button"
                            className={styles.dragHandle}
                            aria-label={`Drag ticket ${ticket.id} to reorder`}
                            title="Drag to reorder"
                            onClick={(event) => event.stopPropagation()}
                            {...attributes}
                            {...listeners}
                        >
                            <GripVerticalIcon size={16} />
                        </button>
                    )}
                </div>
            </td>

            {/* Ticket type */}
            <td>
                <span
                    className={`${styles.typeBadge} ${styles[ticket.type.toLowerCase()]}`}
                >
                    {ticket.type}
                </span>
            </td>

            {/* Ticket title */}
            <td>
                <span
                    className={styles.ticketTitle}
                    title={ticket.title}
                    aria-label={ticket.title}
                >
                    {truncateBacklogTitle(ticket.title)}
                </span>
            </td>

            {/* Parent ticket */}
            <td>
                {ticket.parent !== null
                    ? (() => {
                        const parentTicket = parentTickets.find(
                            (item) => item.id === ticket.parent
                        );

                        return parentTicket
                            ? (
                                <span
                                    title={parentTicket.title}
                                    aria-label={`${parentTicket.id} — ${parentTicket.title}`}
                                >
                                    #{parentTicket.id} — {truncateBacklogTitle(parentTicket.title, 40)}
                                </span>
                            )
                            : `#${ticket.parent}`;
                    })()
                    : "-"}
            </td>

            {/* Assigned team names */}
            <td>
                {ticket.teams.length > 0
                    ? ticket.teams
                        .map((teamId) => {
                            const team = teams.find(
                                (item) => item.id === teamId
                            );

                            return team ? team.name : teamId;
                        })
                        .join(", ")
                    : "-"}
            </td>

            {/* Estimate points */}
            <td className={styles.pointsCell}>
                {ticket.estimate_points !== null ? `${ticket.estimate_points} pts` : "-"}
            </td>

            {/* Status */}
            <td>
                <span className={styles.statusBadge}>
                    {ticket.status.replace(/_/g, " ")}
                </span>
            </td>
        </tr>
    );
}

export default function ProductBacklogTable({
    tickets,
    canReorder,
    parentTickets,
    teams,
    onTicketClick
}: ProductBacklogTableProps) {
    const [orderedTickets, setOrderedTickets] =
        React.useState<BacklogTicket[]>(tickets);
    const latestTickets = React.useRef(tickets);

    const [activeTicket, setActiveTicket] =
        React.useState<BacklogTicket | null>(null);

    const [isSavingOrder, setIsSavingOrder] =
        React.useState(false);

    const [reorderNotification, setReorderNotification] =
        React.useState<{
            type: "success" | "error";
            message: string;
        } | null>(null);

    // Synchronize local state with tickets fetched from the backend.
    React.useEffect(() => {
        latestTickets.current = tickets;
        setOrderedTickets(tickets);
    }, [tickets]);

    // Configure mouse and keyboard dragging.
    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 5,
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleDragStart = (event: DragStartEvent) => {
        const current =
            orderedTickets.find((ticket) => ticket.id === event.active.id) ??
            null;
        setActiveTicket(current);
    };

    /**
     * Persist the new ticket order after dragging.
     */
    const handleDragEnd = async (event: DragEndEvent) => {
        setReorderNotification(null);

        const { active, over } = event;

        if (!canReorder || !over || active.id === over.id || isSavingOrder) {
            return;
        }

        const oldIndex = orderedTickets.findIndex(
            (ticket) => ticket.id === active.id
        );

        const newIndex = orderedTickets.findIndex(
            (ticket) => ticket.id === over.id
        );

        if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
            return;
        }

        const movedTicket = orderedTickets[oldIndex];
        const targetTicket = orderedTickets[newIndex];
        if (!movedTicket || !targetTicket) return;

        const activeRect = active.rect.current.translated;
        const activeCenterY = activeRect
            ? activeRect.top + activeRect.height / 2
            : null;
        const placement = getBacklogDropPlacement(
            getPointerY(event) ?? activeCenterY,
            over.rect.top,
            over.rect.height,
            oldIndex < newIndex ? "after" : "before"
        );
        const remainingTickets = orderedTickets.filter(
            (ticket) => ticket.id !== movedTicket.id
        );
        const targetIndex = remainingTickets.findIndex(
            (ticket) => ticket.id === targetTicket.id
        );
        if (targetIndex === -1) return;

        const insertionIndex =
            targetIndex + (placement === "after" ? 1 : 0);
        const reorderedTickets = [...remainingTickets];
        reorderedTickets.splice(insertionIndex, 0, movedTicket);

        // Update the UI immediately.
        setOrderedTickets(reorderedTickets);
        setIsSavingOrder(true);

        try {
            const savedTickets = await reorderBacklogTicket(
                movedTicket.id,
                targetTicket.id,
                placement
            );

            const savedTicketsById = new Map(
                savedTickets.map((ticket) => [ticket.id, ticket] as const)
            );
            setOrderedTickets(
                latestTickets.current
                    .map((ticket) => savedTicketsById.get(ticket.id) ?? ticket)
                    .sort((a, b) => a.priority - b.priority || a.id - b.id)
            );
            setReorderNotification({
                type: "success",
                message: `"${movedTicket.title}" moved ${placement} "${targetTicket.title}".`,
            });
        } catch (error) {
            setOrderedTickets(latestTickets.current);
            setReorderNotification({
                type: "error",
                message:
                    error instanceof Error
                        ? error.message
                        : "Failed to save the new ticket order.",
            });
        } finally {
            setIsSavingOrder(false);
        }
    };

    if (orderedTickets.length === 0) {
        return (
            <div className={styles.emptyState}>
                No tickets found in the product backlog.
            </div>
        );
    }

    return (
        <div className={styles.tableContainer}>
            {/* Reorder notification */}
            {reorderNotification && (
                <Notification
                    type={reorderNotification.type}
                    message={reorderNotification.message}
                />
            )}

            <DndContext
                sensors={canReorder ? sensors : []}
                collisionDetection={pointerAwareCollisionDetection}
                autoScroll={{
                    threshold: { x: 0, y: 0.12 },
                    acceleration: 8,
                }}
                onDragStart={handleDragStart}
                onDragEnd={(event) => {
                    setActiveTicket(null);
                    void handleDragEnd(event);
                }}
                onDragCancel={() => setActiveTicket(null)}
            >
                <table className={styles.table}>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>TYPE</th>
                            <th>TITLE</th>
                            <th>PARENT</th>
                            <th>TEAM</th>
                            <th>PTS</th>
                            <th>STATUS</th>
                        </tr>
                    </thead>

                    <SortableContext
                        items={orderedTickets.map(
                            (ticket) => ticket.id
                        )}
                        strategy={verticalListSortingStrategy}
                    >
                        <tbody>
                            {orderedTickets.map((ticket) => (
                                <SortableTicketRow
                                    key={ticket.id}
                                    canReorder={canReorder}
                                    ticket={ticket}
                                    parentTickets={parentTickets}
                                    teams={teams}
                                    onTicketClick={onTicketClick}
                                />
                            ))}
                        </tbody>
                    </SortableContext>
                </table>

                <DragOverlay>
                    {activeTicket ? (
                        <div className={styles.dragOverlayRow}>
                            <span className={styles.ticketNumber}>
                                #{activeTicket.id}
                            </span>
                            <span
                                className={`${styles.typeBadge} ${styles[activeTicket.type.toLowerCase()]}`}
                            >
                                {activeTicket.type}
                            </span>
                            <strong className={styles.ticketTitle}>
                                {truncateBacklogTitle(activeTicket.title)}
                            </strong>
                            <span className={styles.pointsCell}>
                                {activeTicket.estimate_points !== null
                                    ? `${activeTicket.estimate_points} pts`
                                    : "-"}
                            </span>
                        </div>
                    ) : null}
                </DragOverlay>
            </DndContext>
        </div>
    );
}
