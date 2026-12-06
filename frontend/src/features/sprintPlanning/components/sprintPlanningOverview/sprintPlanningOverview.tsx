import { useRef, useState, type DragEvent } from "react";

import Button from "../../../../components/button/Button";
import Column from "../../../../components/column/column";
import TicketCard, {
    getTicketCardPriorityClass,
    TicketCardTitle,
    ticketCardStyles,
} from "../../../../components/ticketCard/ticketCard";
import {
    CloseIcon,
    FilterIcon,
    GripVerticalIcon,
    SearchIcon,
} from "../../../../components/icons/Icons";
import type { BacklogTicket } from "../../../productBacklog/productBacklogTypes";
import type { PlannedTicket, PlanningTeam, SprintDraft } from "../../sprintPlanningTypes";
import { formatSprintDate } from "../../sprintPlanningUtils";
import { formatLabel } from "../../../../utils/stringUtils";
import SprintPlanningFilters from "../sprintPlanningFilters/sprintPlanningFilters";
import styles from "./sprintPlanningOverview.module.css";

interface SprintPlanningOverviewProps {
    tickets: BacklogTicket[];
    sprints: SprintDraft[];
    teams: PlanningTeam[];
    plannedBySprint: Record<number, PlannedTicket[]>;
    selectedTeamId: number | null;
    canCreateSprint: boolean;
    canPlanSprint: boolean;
    canEditTeams: boolean;
    planningLockedBySprint: Record<number, boolean>;
    search: string;
    onSearchChange: (value: string) => void;
    typeFilter: string;
    statusFilter: string;
    onOpenFilter: () => void;
    filterOpen: boolean;
    onCloseFilter: () => void;
    onTypeFilterChange: (value: string) => void;
    onStatusFilterChange: (value: string) => void;
    onCreateSprint: () => void;
    onSelectSprint: (sprintId: number) => void;
    onViewTicket: (ticket: BacklogTicket) => void;
    onAssignTeams: (ticket: BacklogTicket) => void;
    onRemoveTeamAssignment: (ticketId: number, teamId: number, teamIds: number[]) => void;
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
    canEditTeams,
    planningLockedBySprint,
    search,
    onSearchChange,
    typeFilter,
    statusFilter,
    onOpenFilter,
    filterOpen,
    onCloseFilter,
    onTypeFilterChange,
    onStatusFilterChange,
    onCreateSprint,
    onSelectSprint,
    onViewTicket,
    onAssignTeams,
    onRemoveTeamAssignment,
    onMoveTicket,
}: SprintPlanningOverviewProps) {
    const filterButtonRef = useRef<HTMLButtonElement>(null);
    const [sprintNameSearch, setSprintNameSearch] = useState("");
    const [sprintDateFrom, setSprintDateFrom] = useState("");
    const [sprintDateTo, setSprintDateTo] = useState("");
    const searchTerm = search.trim().toLowerCase();
    const overviewFilterCount = Number(Boolean(typeFilter)) + Number(Boolean(statusFilter));
    const backlogTickets = tickets
        .filter((ticket) => !typeFilter || ticket.type === typeFilter)
        .filter((ticket) => !statusFilter || ticket.status === statusFilter)
        .filter((ticket) => !searchTerm
            || ticket.title.toLowerCase().includes(searchTerm)
            || ticket.description.toLowerCase().includes(searchTerm));
    const sprintDateRangeIsInvalid = Boolean(
        sprintDateFrom && sprintDateTo && sprintDateFrom > sprintDateTo
    );
    const sprintSearchTerm = sprintNameSearch.trim().toLowerCase();
    const filteredSprints = sprintDateRangeIsInvalid
        ? []
        : sprints.filter((sprint) =>
            sprint.name.toLowerCase().includes(sprintSearchTerm)
            && (!sprintDateFrom || sprint.endDate >= sprintDateFrom)
            && (!sprintDateTo || sprint.startDate <= sprintDateTo)
        );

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
                        <button
                            ref={filterButtonRef}
                            type="button"
                            className={styles.filterButton}
                            title={overviewFilterCount > 0
                                ? `${overviewFilterCount} filters applied`
                                : "Filter backlog"}
                            onClick={filterOpen ? onCloseFilter : onOpenFilter}
                        >
                            <span className={styles.filterIconWrapper} aria-hidden="true">
                                <FilterIcon size={16} />
                                {overviewFilterCount > 0 && (
                                    <span className={styles.filterCountBadge}>{overviewFilterCount}</span>
                                )}
                            </span>
                            Filters
                        </button>
                    </div>
                    <div className={`${styles.sprintSearchContainer} ${styles.panelSearchContainer}`}>
                        <span className={styles.sprintSearchIcon} aria-hidden="true">
                            <SearchIcon size={16} />
                        </span>
                        <input
                            className={styles.sprintSearchInput}
                            type="text"
                            value={search}
                            onChange={(event) => onSearchChange(event.target.value)}
                            placeholder="Search backlog..."
                            aria-label="Search backlog"
                        />
                        {search && (
                            <button
                                type="button"
                                className={styles.clearSprintSearchButton}
                                onClick={() => onSearchChange("")}
                                aria-label="Clear backlog search"
                            >
                                <CloseIcon size={16} />
                            </button>
                        )}
                    </div>
                    <div className={styles.overviewBacklogList}>
                        {backlogTickets.map((ticket) => (
                            <TicketCard
                                as="article"
                                key={ticket.id}
                                compact
                                className={styles.overviewTicket}
                                draggable={canPlanSprint}
                                onDragStart={(event) => {
                                    event.dataTransfer.setData("text/plain", String(ticket.id));
                                    event.dataTransfer.setData("application/x-scrumflow-sprint-id", "");
                                    event.dataTransfer.effectAllowed = "move";
                                }}
                                onClick={() => onViewTicket(ticket)}
                            >
                                <div className={ticketCardStyles.cardTop}>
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
                                    <span className={[
                                        styles.statusBadge,
                                        canPlanSprint ? styles.statusBadgeBeforeDrag : "",
                                    ].filter(Boolean).join(" ")}>
                                        {ticket.status.replace(/_/g, " ")}
                                    </span>
                                    {canPlanSprint && (
                                        <span className={styles.dragIcon} aria-hidden="true">
                                            <GripVerticalIcon size={15} />
                                        </span>
                                    )}
                                </div>
                                <TicketCardTitle title={ticket.title} />
                                <div className={ticketCardStyles.cardFooter}>
                                    <div className={styles.overviewTicketTeams}>
                                        {canEditTeams && (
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
                                        {ticket.teams.map((teamId) => {
                                            const teamName = teams.find((team) => team.id === teamId)?.name
                                                ?? `Team ${teamId}`;
                                            return (
                                                <span className={styles.overviewTeamChip} key={teamId}>
                                                    {teamName}
                                                    {canEditTeams && (
                                                        <button
                                                            type="button"
                                                            aria-label={`Remove ${teamName} from ${ticket.title}`}
                                                            onClick={(event) => {
                                                                event.stopPropagation();
                                                                onRemoveTeamAssignment(ticket.id, teamId, ticket.teams);
                                                            }}
                                                        >
                                                            ×
                                                        </button>
                                                    )}
                                                </span>
                                            );
                                        })}
                                    </div>
                                    <strong className={ticketCardStyles.points}>
                                        {ticket.estimate_points === null
                                            ? "Not estimated"
                                            : `${ticket.estimate_points} pts`}
                                    </strong>
                                </div>
                            </TicketCard>
                        ))}
                        {!tickets.length && (
                            <p className={styles.emptyState}>No tickets left in the backlog.</p>
                        )}
                        {tickets.length > 0 && backlogTickets.length === 0 && (
                            <p className={styles.emptyState}>No backlog tickets match these filters.</p>
                        )}
                    </div>
                </section>

                <SprintPlanningFilters
                    variant="overview"
                    isOpen={filterOpen}
                    anchorElement={filterButtonRef.current}
                    onClose={onCloseFilter}
                    typeFilter={typeFilter}
                    onTypeFilterChange={onTypeFilterChange}
                    statusFilter={statusFilter}
                    onStatusFilterChange={onStatusFilterChange}
                />

                <div className={styles.sprintArea} role="region" aria-label="Sprints">
                    <div className={styles.sprintSearchControls}>
                        <div className={styles.sprintSearchContainer}>
                            <span className={styles.sprintSearchIcon} aria-hidden="true">
                                <SearchIcon size={16} />
                            </span>
                            <input
                                className={styles.sprintSearchInput}
                                type="text"
                                value={sprintNameSearch}
                                onChange={(event) => setSprintNameSearch(event.target.value)}
                                placeholder="Search sprints by name..."
                                aria-label="Search sprints by name"
                            />
                            {sprintNameSearch && (
                                <button
                                    type="button"
                                    className={styles.clearSprintSearchButton}
                                    onClick={() => setSprintNameSearch("")}
                                    aria-label="Clear sprint search"
                                >
                                    <CloseIcon size={16} />
                                </button>
                            )}
                        </div>
                        <label className={styles.sprintDateFilter}>
                            <span>From</span>
                            <input
                                type="date"
                                value={sprintDateFrom}
                                onChange={(event) => setSprintDateFrom(event.target.value)}
                                aria-label="Sprint range start date"
                            />
                        </label>
                        <label className={styles.sprintDateFilter}>
                            <span>To</span>
                            <input
                                type="date"
                                value={sprintDateTo}
                                onChange={(event) => setSprintDateTo(event.target.value)}
                                aria-label="Sprint range end date"
                            />
                        </label>
                    </div>
                    {sprintDateRangeIsInvalid && (
                        <p className={styles.sprintDateError} role="alert">
                            The end date must be on or after the start date.
                        </p>
                    )}
                    <div className={styles.sprintCarousel} aria-label="Sprint carousel">
                        {filteredSprints.map((sprint) => {
                        const planned = plannedBySprint[sprint.id] ?? [];
                        const canDragSprintTickets = canPlanSprint && !planningLockedBySprint[sprint.id];
                        const canChangeSprintTeams = canEditTeams && !planningLockedBySprint[sprint.id];
                        return (
                            <Column
                                key={sprint.id}
                                title={sprint.name}
                                className={styles.sprintColumn}
                                ariaLabel={sprint.name}
                                emptyMessage={planned.length === 0 ? "No tickets here" : undefined}
                                headerContent={
                                    <button
                                        type="button"
                                        className={styles.sprintColumnTitle}
                                        onClick={() => onSelectSprint(sprint.id)}
                                    >
                                        <div>
                                            <strong>{sprint.name}</strong>
                                            <span>{formatSprintDate(sprint.startDate)} - {formatSprintDate(sprint.endDate)}</span>
                                        </div>
                                        <span aria-hidden="true">›</span>
                                    </button>
                                }
                                onDragOver={(event) => {
                                    if (canPlanSprint) event.preventDefault();
                                }}
                                onDrop={(event) => handleDrop(event, sprint.id)}
                            >
                                {planned.map(({ ticket }) => (
                                    <TicketCard
                                        as="article"
                                        key={ticket.id}
                                        className={styles.overviewSprintTicket}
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
                                        <div className={ticketCardStyles.cardTop}>
                                            <span className={`${ticketCardStyles.typeBadge} ${styles[ticket.type.toLowerCase()]}`}>
                                                {ticket.type}
                                            </span>
                                            {ticket.priority_level ? (
                                                <span
                                                    className={`${ticketCardStyles.priorityBadge} ${getTicketCardPriorityClass(ticket.priority_level)}`}
                                                >
                                                    {formatLabel(ticket.priority_level)}
                                                </span>
                                            ) : "-" }
                                            <span className={ticketCardStyles.ticketId}>#{ticket.id}</span>
                                            <span className={[
                                                styles.statusBadge,
                                                canDragSprintTickets ? styles.statusBadgeBeforeDrag : "",
                                            ].filter(Boolean).join(" ")}>
                                                {ticket.status.replace(/_/g, " ")}
                                            </span>
                                            {canDragSprintTickets && (
                                                <span className={styles.dragIcon} aria-hidden="true">
                                                    <GripVerticalIcon size={15} />
                                                </span>
                                            )}
                                        </div>
                                        <TicketCardTitle title={ticket.title} />
                                        <div className={ticketCardStyles.cardFooter}>
                                            <div className={`${styles.overviewTicketTeams} ${styles.overviewSprintTicketTeams}`}>
                                                {ticket.teams.length
                                                    ? ticket.teams.map((teamId) => {
                                                        const teamName = teams.find((team) => team.id === teamId)?.name
                                                            ?? `Team ${teamId}`;
                                                        return (
                                                            <span className={styles.overviewTeamChip} key={teamId}>
                                                                {teamName}
                                                                {canChangeSprintTeams && (
                                                                    <button
                                                                        type="button"
                                                                        aria-label={`Remove ${teamName} from ${ticket.title}`}
                                                                        onClick={(event) => {
                                                                            event.stopPropagation();
                                                                            onRemoveTeamAssignment(
                                                                                ticket.id,
                                                                                teamId,
                                                                                ticket.teams
                                                                            );
                                                                        }}
                                                                    >
                                                                        ×
                                                                    </button>
                                                                )}
                                                            </span>
                                                        );
                                                    })
                                                    : <span>Unassigned</span>}
                                            </div>
                                            <strong className={ticketCardStyles.points}>
                                                {ticket.estimate_points === null
                                                    ? "Not estimated"
                                                    : `${ticket.estimate_points} pts`}
                                            </strong>
                                        </div>
                                    </TicketCard>
                                ))}
                            </Column>
                        );
                        })}
                        {!sprints.length && (
                            <p className={styles.emptyState}>No sprints available.</p>
                        )}
                        {sprints.length > 0 && !sprintDateRangeIsInvalid && !filteredSprints.length && (
                            <p className={styles.emptyState}>No sprints match these filters.</p>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
