import type { DragEvent } from "react";

import Button from "../../../../components/button/Button";
import type { BacklogTicket } from "../../../productBacklog/productBacklogTypes";
import type { PlannedTicket, PlanningTeam, SprintDraft } from "../../sprintPlanningTypes";
import { formatSprintDate } from "../../sprintPlanningUtils";
import { formatLabel } from "../../../../utils/stringUtils";
import styles from "./sprintPlanningOverview.module.css";

interface SprintPlanningOverviewProps {
    tickets: BacklogTicket[];
    sprints: SprintDraft[];
    teams: PlanningTeam[];
    plannedBySprint: Record<number, PlannedTicket[]>;
    selectedTeamId: number | null;
    canCreateSprint: boolean;
    canPlanSprint: boolean;
    planningLockedBySprint: Record<number, boolean>;
    search: string;
    onSearchChange: (value: string) => void;
    typeFilter: string;
    statusFilter: string;
    onOpenFilter: () => void;
    onCreateSprint: () => void;
    onSelectSprint: (sprintId: number) => void;
    onViewTicket: (ticket: BacklogTicket) => void;
    onAssignTeams: (ticket: BacklogTicket) => void;
    onMoveTicket: (
        ticketId: number,
        destinationSprintId: number | null,
        teamIds?: number[],
        sourceSprintId?: number | null
    ) => void;
}

function readDraggedTicket(event: DragEvent<HTMLElement>) {
    const ticketValue = event.dataTransfer.getData("text/plain");
    if (!ticketValue) return null;
    const ticketId = Number(ticketValue);
    if (!Number.isSafeInteger(ticketId)) return null;

    const sourceValue = event.dataTransfer.getData("application/x-scrumflow-sprint-id");
    const sourceSprintId = sourceValue ? Number(sourceValue) : null;
    if (sourceSprintId !== null && !Number.isSafeInteger(sourceSprintId)) return null;

    return { ticketId, sourceSprintId };
}

export default function SprintPlanningOverview({
    tickets,
    sprints,
    teams,
    plannedBySprint,
    selectedTeamId,
    canCreateSprint,
    canPlanSprint,
    planningLockedBySprint,
    search,
    onSearchChange,
    typeFilter,
    statusFilter,
    onOpenFilter,
    onCreateSprint,
    onSelectSprint,
    onViewTicket,
    onAssignTeams,
    onMoveTicket,
}: SprintPlanningOverviewProps) {
    const searchTerm = search.trim().toLowerCase();
    const backlogTickets = tickets
        .filter((ticket) => !typeFilter || ticket.type === typeFilter)
        .filter((ticket) => !statusFilter || ticket.status === statusFilter)
        .filter((ticket) => !searchTerm
            || ticket.title.toLowerCase().includes(searchTerm)
            || ticket.description.toLowerCase().includes(searchTerm));

    const handleDrop = (
        event: DragEvent<HTMLElement>,
        destinationSprintId: number | null
    ) => {
        event.preventDefault();
        if (!canPlanSprint) return;

        const dragged = readDraggedTicket(event);
        if (!dragged) return;
        if (destinationSprintId === null && dragged.sourceSprintId === null) return;

        const ticket = tickets.find((item) => item.id === dragged.ticketId)
            ?? Object.values(plannedBySprint)
                .flat()
                .find((planned) => planned.ticket.id === dragged.ticketId)?.ticket;
        if (!ticket) return;

        const destinationTeamIds = destinationSprintId === null
            ? undefined
            : ticket.teams.length
                ? ticket.teams
                : selectedTeamId === null
                    ? []
                    : [selectedTeamId];
        onMoveTicket(
            dragged.ticketId,
            destinationSprintId,
            destinationTeamIds,
            dragged.sourceSprintId
        );
    };

    return (
        <>
            <header className={styles.overviewHeader}>
                <div className="page-title">
                    <h1>Sprint Planning Overview</h1>
                    <p className="page-description">
                        Consolidate the product backlog and plan every sprint.
                    </p>
                </div>
                {canCreateSprint && (
                    <Button type="button" onClick={onCreateSprint}>+ New Sprint</Button>
                )}
            </header>

            <div className={styles.overviewGrid}>
                <section
                    className={styles.backlogPanel}
                    aria-labelledby="overview-backlog-heading"
                    onDragOver={(event) => {
                        if (canPlanSprint) event.preventDefault();
                    }}
                    onDrop={(event) => handleDrop(event, null)}
                >
                    <div className={styles.panelHeading}>
                        <h2 id="overview-backlog-heading">Product Backlog</h2>
                        <button type="button" className={styles.filterButton} onClick={onOpenFilter}>
                            Filters
                        </button>
                    </div>
                    <input
                        className={styles.backlogSearch}
                        type="search"
                        value={search}
                        onChange={(event) => onSearchChange(event.target.value)}
                        placeholder="Search backlog..."
                        aria-label="Search backlog"
                    />
                    <div className={styles.overviewBacklogList}>
                        {backlogTickets.map((ticket) => (
                            <article
                                key={ticket.id}
                                className={`${styles.overviewTicket} ${canPlanSprint ? styles.draggableTicket : ""}`}
                                draggable={canPlanSprint}
                                onDragStart={(event) => {
                                    event.dataTransfer.setData("text/plain", String(ticket.id));
                                    event.dataTransfer.setData("application/x-scrumflow-sprint-id", "");
                                    event.dataTransfer.effectAllowed = "move";
                                }}
                                onClick={() => onViewTicket(ticket)}
                            >
                                <div>
                                    <span className={styles.ticketId}>#{ticket.id}</span>
                                    <strong>{ticket.title}</strong>
                                </div>
                                <div className={styles.overviewTicketMeta}>
                                    <span>{ticket.type}</span>
                                    <span>{ticket.status.replace(/_/g, " ")}</span>
                                    <span>{ticket.estimate_points} pts</span>
                                    {ticket.priority_level ? (
                                        <span
                                            className={`${styles.priorityBadge} ${styles[ticket.priority_level.toLowerCase()]}`}
                                        >
                                            {formatLabel(ticket.priority_level)}
                                        </span>
                                    ) : "-"}
                                </div>
                                <div className={styles.overviewTicketTeams}>
                                    {canPlanSprint && (
                                        <button
                                            type="button"
                                            className={styles.addTeamButton}
                                            aria-label={`Add teams to ${ticket.title}`}
                                            title="Assign teams"
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                onAssignTeams(ticket);
                                            }}
                                        >
                                            +
                                        </button>
                                    )}
                                    {ticket.teams.map((teamId) => (
                                        <span key={teamId}>
                                            {teams.find((team) => team.id === teamId)?.name ?? `Team ${teamId}`}
                                        </span>
                                    ))}
                                </div>
                            </article>
                        ))}
                        {!tickets.length && (
                            <p className={styles.emptyState}>No tickets left in the backlog.</p>
                        )}
                        {tickets.length > 0 && backlogTickets.length === 0 && (
                            <p className={styles.emptyState}>No backlog tickets match these filters.</p>
                        )}
                    </div>
                </section>

                <div className={styles.sprintCarousel} aria-label="Sprint carousel">
                    {sprints.map((sprint) => {
                        const planned = plannedBySprint[sprint.id] ?? [];
                        const canDragSprintTickets = canPlanSprint && !planningLockedBySprint[sprint.id];
                        return (
                            <section
                                key={sprint.id}
                                className={styles.sprintColumn}
                                aria-label={sprint.name}
                                onDragOver={(event) => {
                                    if (canPlanSprint) event.preventDefault();
                                }}
                                onDrop={(event) => handleDrop(event, sprint.id)}
                            >
                                <button
                                    type="button"
                                    className={styles.sprintColumnHeader}
                                    onClick={() => onSelectSprint(sprint.id)}
                                >
                                    <div>
                                        <strong>{sprint.name}</strong>
                                        <span>{formatSprintDate(sprint.startDate)} - {formatSprintDate(sprint.endDate)}</span>
                                    </div>
                                    <span aria-hidden="true">›</span>
                                </button>
                                <div className={styles.sprintColumnTickets}>
                                    {planned.map(({ ticket }) => (
                                        <article
                                            key={ticket.id}
                                            className={`${styles.overviewSprintTicket} ${canDragSprintTickets ? styles.draggableTicket : ""}`}
                                            draggable={canDragSprintTickets}
                                            onDragStart={(event) => {
                                                event.stopPropagation();
                                                event.dataTransfer.setData("text/plain", String(ticket.id));
                                                event.dataTransfer.setData(
                                                    "application/x-scrumflow-sprint-id",
                                                    String(sprint.id)
                                                );
                                                event.dataTransfer.effectAllowed = "move";
                                            }}
                                            onClick={() => onViewTicket(ticket)}
                                        >
                                            <div>
                                                <span className={styles.ticketId}>#{ticket.id}</span>
                                                <strong>{ticket.title}</strong>
                                            </div>
                                            <div className={styles.overviewTicketMeta}>
                                                <span>{ticket.type}</span>
                                                <span>{ticket.status.replace(/_/g, " ")}</span>
                                                <span>{ticket.estimate_points} pts</span>
                                                {ticket.priority_level ? (
                                                    <span
                                                        className={`${styles.priorityBadge} ${styles[ticket.priority_level.toLowerCase()]}`}
                                                    >
                                                        {formatLabel(ticket.priority_level)}
                                                    </span>
                                                ) : "-"}
                                            </div>
                                            {canPlanSprint && (
                                                <button
                                                    type="button"
                                                    className={styles.removeTicket}
                                                    aria-label={`Remove ${ticket.title} from sprint`}
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        onMoveTicket(ticket.id, null, undefined, sprint.id);
                                                    }}
                                                >
                                                    ×
                                                </button>
                                            )}
                                        </article>
                                    ))}
                                </div>
                                <div className={styles.compactDropZone}>Drop ticket here</div>
                            </section>
                        );
                    })}
                    {!sprints.length && (
                        <p className={styles.emptyState}>No sprints available.</p>
                    )}
                </div>
            </div>
        </>
    );
}
