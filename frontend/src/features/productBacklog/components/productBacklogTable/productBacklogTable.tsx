import * as React from "react";
import { DndContext, DragOverlay } from "@dnd-kit/core";
import {
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import type { BacklogTicket } from "../../productBacklogTypes";
import { truncateBacklogTitle } from "../../productBacklogUtils";

import Notification from "../../../../components/notification/notification";
import { GripVerticalIcon, TrashIcon } from "../../../../components/icons/Icons";
import type { ApiTeam } from "../../../teams/teamsTypes";
import { formatLabel } from "../../../../utils/stringUtils";

import useBacklogTableReorder from "./useBacklogTableReorder";
import styles from "./productBacklogTable.module.css";

interface ProductBacklogTableProps {
    tickets: BacklogTicket[];
    onReordered?: (tickets: BacklogTicket[]) => void;
    canReorder: boolean;
    parentTickets: BacklogTicket[];
    teams: ApiTeam[];
    emptyMessage?: string;
    // The ticket in the drawer. While there is one, some columns are hidden
    selectedTicketId?: number;
    onTicketClick: (ticket: BacklogTicket) => void;
    onDelete?: (ticket: BacklogTicket) => void;
}

interface SortableTicketRowProps {
    ticket: BacklogTicket;
    canReorder: boolean;
    isSelected: boolean;
    isCompact: boolean;
    parentTicketsById: ReadonlyMap<number, BacklogTicket>;
    teams: ApiTeam[];
    onTicketClick: (ticket: BacklogTicket) => void;
    onDelete?: (ticket: BacklogTicket) => void;
    onRowRef: (
        ticketId: number,
        row: HTMLTableRowElement | null
    ) => void;
}

function renderTeamNames(ticket: BacklogTicket, teams: ApiTeam[]) {
    if (ticket.teams.length === 0) {
        return "-";
    }

    const teamNames = ticket.teams.map((teamId) =>
        teams.find((team) => team.id === teamId)?.name ?? String(teamId)
    ).join(", ");

    return (
        <span
            title={teamNames}
            aria-label={teamNames}
        >
            {truncateBacklogTitle(teamNames)}
        </span>
    );
}

function renderParentTicket(
    parentId: number | null,
    parentTicketsById: ReadonlyMap<number, BacklogTicket>
) {
    if (parentId === null) {
        return "-";
    }

    const parentTicket = parentTicketsById.get(parentId);
    if (!parentTicket) {
        return `#${parentId}`;
    }

    return (
        <span
            title={parentTicket.title}
            aria-label={`${parentTicket.id} — ${parentTicket.title}`}
        >
            #{parentTicket.id} — {truncateBacklogTitle(parentTicket.title)}
        </span>
    );
}

/**
 * A single sortable ticket row.
 */
function SortableTicketRow({
    ticket,
    canReorder,
    isSelected,
    isCompact,
    parentTicketsById,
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
            className={`${styles.clickableRow} ${isSelected ? styles.selectedRow : ""}`}
            aria-current={isSelected ? "true" : undefined}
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
            {!isCompact && <td>{renderParentTicket(ticket.parent, parentTicketsById)}</td>}

            {/* Assigned team names */}
            {!isCompact && <td>{renderTeamNames(ticket, teams)}</td>}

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

            {!isCompact && onDelete && (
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
    onReordered,
    canReorder,
    parentTickets,
    teams,
    emptyMessage = "No tickets found in the product backlog.",
    selectedTicketId,
    onTicketClick,
    onDelete,
}: ProductBacklogTableProps) {
    const isCompact = selectedTicketId !== undefined;
    const {
        orderedTickets,
        activeTicket,
        activeColumnWidths,
        reorderNotification,
        sensors,
        collisionDetection,
        registerTicketRow,
        handleDragStart,
        handleDragEnd,
        handleDragCancel,
    } = useBacklogTableReorder({ tickets, canReorder, onReordered });

    // Creates a hashmap with parents for direct O(1) access 
    const parentTicketsById = React.useMemo(
        () =>
            new Map(
                parentTickets.map((ticket) => [ticket.id, ticket] as const)
            ),
        [parentTickets]
    );

    if (orderedTickets.length === 0) {
        return (
            <div className={styles.emptyState}>
                {emptyMessage}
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
                sensors={sensors}
                collisionDetection={collisionDetection}
                autoScroll={{
                    threshold: { x: 0, y: 0.12 },
                    acceleration: 8,
                }}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                onDragCancel={handleDragCancel}
            >
                <table className={`${styles.table} ${isCompact ? styles.compact : ""}`}>
                    <thead>
                        <tr>
                            <th className={styles.idColumn}>ID</th>
                            <th className={styles.typeColumn}>TYPE</th>
                            <th>TITLE</th>
                            <th className={styles.priorityColumn}>PRIORITY</th>
                            {!isCompact && <th>PARENT</th>}
                            {!isCompact && <th className={styles.teamColumn}>TEAM</th>}
                            <th className={styles.pointsColumn}>PTS</th>
                            <th className={styles.statusColumn}>STATUS</th>
                            {!isCompact && onDelete && (
                                <th className={`${styles.actionsCell} ${styles.actionsColumn}`}>ACTIONS</th>
                            )}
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
                                    isSelected={ticket.id === selectedTicketId}
                                    isCompact={isCompact}
                                    ticket={ticket}
                                    parentTicketsById={parentTicketsById}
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
                            {!isCompact && (
                                <>
                                    <div className={styles.dragOverlayCell}>
                                        {renderParentTicket(
                                            activeTicket.parent,
                                            parentTicketsById
                                        )}
                                    </div>
                                    <div className={styles.dragOverlayCell}>
                                        {renderTeamNames(activeTicket, teams)}
                                    </div>
                                </>
                            )}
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
                            {!isCompact && onDelete && <div className={styles.dragOverlayCell} />}
                        </div>
                    ) : null}
                </DragOverlay>
            </DndContext>
        </div>
    );
}
