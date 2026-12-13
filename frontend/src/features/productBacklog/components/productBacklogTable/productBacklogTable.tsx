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
    reorderBacklogTicketsToDropIndex,
    truncateBacklogTitle,
} from "../../productBacklogUtils";

import Notification from "../../../../components/notification/notification";
import { GripVerticalIcon, TrashIcon } from "../../../../components/icons/Icons";
import type { ApiTeam } from "../../../teams/teamsTypes";
import { formatLabel } from "../../../../utils/stringUtils";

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

interface ProductBacklogTableProps {
    tickets: BacklogTicket[];
    canReorder: boolean;
    parentTickets: BacklogTicket[];
    teams: ApiTeam[];
    onTicketClick: (ticket: BacklogTicket) => void;
    onDelete?: (ticket: BacklogTicket) => void;
}

interface SortableTicketRowProps {
    ticket: BacklogTicket;
    canReorder: boolean;
    parentTickets: BacklogTicket[];
    teams: ApiTeam[];
    onTicketClick: (ticket: BacklogTicket) => void;
    onDelete?: (ticket: BacklogTicket) => void;
    onRowRef: (
        ticketId: number,
        row: HTMLTableRowElement | null
    ) => void;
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
    onDelete,
    onRowRef,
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
            ref={(row) => {
                setNodeRef(row);
                onRowRef(ticket.id, row);
            }}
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

            {/* Priority */}
            <td>
                {ticket.priority_level ? (
                    <span
                        className={`${styles.priorityBadge} ${styles[ticket.priority_level.toLowerCase()]}`}
                    >
                        {formatLabel(ticket.priority_level)}
                    </span>
                ) : "-"}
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
            {onDelete && (
                <td className={styles.actionsCell}>
                    <button
                        type="button"
                        className={styles.deleteButton}
                        aria-label={`Delete ticket #${ticket.id}`}
                        title="Delete ticket"
                        onClick={(event) => {
                            event.stopPropagation();
                            onDelete(ticket);
                        }}
                    >
                        <TrashIcon size={16} />
                    </button>
                </td>
            )}
        </tr>
    );
}

export default function ProductBacklogTable({
    tickets,
    canReorder,
    parentTickets,
    teams,
    onTicketClick,
    onDelete,
}: ProductBacklogTableProps) {
    const [orderedTickets, setOrderedTickets] =
        React.useState<BacklogTicket[]>(tickets);
    const latestTickets = React.useRef(tickets);

    const [activeTicket, setActiveTicket] =
        React.useState<BacklogTicket | null>(null);
    const [activeColumnWidths, setActiveColumnWidths] =
        React.useState<number[]>([]);
    const ticketRows = React.useRef(
        new Map<number, HTMLTableRowElement>()
    );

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

        const activeRow =
            typeof event.active.id === "number"
                ? ticketRows.current.get(event.active.id)
                : undefined;
        setActiveColumnWidths(
            activeRow
                ? Array.from(activeRow.cells, (cell) =>
                    cell.getBoundingClientRect().width
                )
                : []
        );
    };

    const registerTicketRow = (
        ticketId: number,
        row: HTMLTableRowElement | null
    ) => {
        if (row) {
            ticketRows.current.set(ticketId, row);
        } else {
            ticketRows.current.delete(ticketId);
        }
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

        const reorder = reorderBacklogTicketsToDropIndex(
            orderedTickets,
            oldIndex,
            newIndex
        );
        if (!reorder) return;
        const { tickets: reorderedTickets, placement } = reorder;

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
                message: `"${movedTicket.title}" moved ${
                    placement === "before" ? "above" : "below"
                } "${targetTicket.title}".`,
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

    const activeParentTicket =
        activeTicket?.parent !== null && activeTicket?.parent !== undefined
            ? parentTickets.find((ticket) => ticket.id === activeTicket.parent)
            : undefined;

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
                    setActiveColumnWidths([]);
                    void handleDragEnd(event);
                }}
                onDragCancel={() => {
                    setActiveTicket(null);
                    setActiveColumnWidths([]);
                }}
            >
                <table className={styles.table}>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>TYPE</th>
                            <th>TITLE</th>
                            <th>PRIORITY</th>
                            <th>PARENT</th>
                            <th>TEAM</th>
                            <th>PTS</th>
                            <th>STATUS</th>
                            {onDelete && <th className={styles.actionsCell}>ACTIONS</th>}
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
                                    onDelete={onDelete}
                                    onRowRef={registerTicketRow}
                                />
                            ))}
                        </tbody>
                    </SortableContext>
                </table>

                <DragOverlay>
                    {activeTicket ? (
                        <div
                            className={styles.dragOverlayRow}
                            style={{
                                gridTemplateColumns:
                                    activeColumnWidths.length > 0
                                        ? activeColumnWidths
                                            .map((width) => `${width}px`)
                                            .join(" ")
                                        : undefined,
                            }}
                        >
                            <div className={styles.dragOverlayCell}>
                                <div className={styles.ticketNumberCell}>
                                    <span className={styles.ticketNumber}>
                                        #{activeTicket.id}
                                    </span>
                                    {canReorder && (
                                        <span
                                            className={styles.dragHandle}
                                            aria-hidden="true"
                                        >
                                            <GripVerticalIcon size={16} />
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className={styles.dragOverlayCell}>
                                <span
                                    className={`${styles.typeBadge} ${styles[activeTicket.type.toLowerCase()]}`}
                                >
                                    {activeTicket.type}
                                </span>
                            </div>
                            <div className={styles.dragOverlayCell}>
                                <strong
                                    className={styles.ticketTitle}
                                    title={activeTicket.title}
                                    aria-label={activeTicket.title}
                                >
                                    {truncateBacklogTitle(activeTicket.title)}
                                </strong>
                            </div>
                            <div className={styles.dragOverlayCell}>
                                {activeTicket.priority_level ? (
                                    <span
                                        className={`${styles.priorityBadge} ${styles[activeTicket.priority_level.toLowerCase()]}`}
                                    >
                                        {formatLabel(activeTicket.priority_level)}
                                    </span>
                                ) : "-"}
                            </div>
                            <div className={styles.dragOverlayCell}>
                                {activeTicket.parent !== null
                                    ? activeParentTicket
                                        ? (
                                            <span
                                                title={activeParentTicket.title}
                                                aria-label={`${activeParentTicket.id} — ${activeParentTicket.title}`}
                                            >
                                                #{activeParentTicket.id} —{" "}
                                                {truncateBacklogTitle(
                                                    activeParentTicket.title,
                                                    40
                                                )}
                                            </span>
                                        )
                                        : `#${activeTicket.parent}`
                                    : "-"}
                            </div>
                            <div className={styles.dragOverlayCell}>
                                {activeTicket.teams.length > 0
                                    ? activeTicket.teams
                                        .map((teamId) => {
                                            const team = teams.find(
                                                (item) => item.id === teamId
                                            );

                                            return team ? team.name : teamId;
                                        })
                                        .join(", ")
                                    : "-"}
                            </div>
                            <div className={`${styles.dragOverlayCell} ${styles.pointsCell}`}>
                                {activeTicket.estimate_points !== null
                                    ? `${activeTicket.estimate_points} pts`
                                    : "-"}
                            </div>
                            <div className={styles.dragOverlayCell}>
                                <span className={styles.statusBadge}>
                                    {activeTicket.status.replace(/_/g, " ")}
                                </span>
                            </div>
                            {onDelete && <div className={styles.dragOverlayCell} />}
                        </div>
                    ) : null}
                </DragOverlay>
            </DndContext>
        </div>
    );
}
