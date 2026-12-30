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
import type { PlannedTicket, SprintDraft } from "../../sprintPlanningTypes";
import { formatSprintDate, getTeamName, isCurrentOrFutureSprint } from "../../sprintPlanningUtils";
import { formatLabel } from "../../../../utils/stringUtils";
import SprintPlanningFilters from "../sprintPlanningFilters/sprintPlanningFilters";
import styles from "./sprintPlanningOverview.module.css";

interface SprintPlanningOverviewProps {
    // False until the tickets arrive, so empty messages don't show too early.
    isLoaded: boolean;
    tickets: BacklogTicket[];
    availableEstimateValues: Array<number | null>;
    sprints: SprintDraft[];
    allTeams: { id: number; name: string }[];
    plannedBySprint: Record<number, PlannedTicket[]>;
    canCreateSprint: boolean;
    canPlanSprint: boolean;
    canEditTeams: boolean;
    // Their teams can't be changed until the save is done.
    savingTicketIds: number[];
    planningLockedBySprint: Record<number, boolean>;
    capacityBySprint: Record<number, number>;
    search: string;
    onSearchChange: (value: string) => void;
    typeFilter: string[];
    statusFilter: string[];
    estimateFilter: string[];
    priorityFilter: string[];
    onOpenFilter: () => void;
    filterOpen: boolean;
    onCloseFilter: () => void;
    onTypeFilterChange: (value: string[]) => void;
    onStatusFilterChange: (value: string[]) => void;
    onEstimateFilterChange: (value: string[]) => void;
    onPriorityFilterChange: (value: string[]) => void;
    onCreateSprint: () => void;
    onSelectSprint: (sprintId: number) => void;
    onViewTicket: (ticket: BacklogTicket) => void;
    onAssignTeams: (ticket: BacklogTicket) => void;
    onRemoveTeamAssignment: (ticketId: number, teamId: number) => void;
    onMoveTicket: (
        ticketId: number,
        destinationSprintId: number | null,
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
    isLoaded,
    tickets,
    availableEstimateValues,
    sprints,
    allTeams,
    plannedBySprint,
    canCreateSprint,
    canPlanSprint,
    canEditTeams,
    savingTicketIds,
    planningLockedBySprint,
    capacityBySprint,
    search,
    onSearchChange,
    typeFilter,
    statusFilter,
    estimateFilter,
    priorityFilter,
    onOpenFilter,
    filterOpen,
    onCloseFilter,
    onTypeFilterChange,
    onStatusFilterChange,
    onEstimateFilterChange,
    onPriorityFilterChange,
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
    /*const searchTerm = search.trim().toLowerCase();
    const overviewFilterCount = typeFilter.length
        + statusFilter.length
        + estimateFilter.length
        + priorityFilter.length;
    const backlogTickets = tickets
        .filter((ticket) => !typeFilter.length || typeFilter.includes(ticket.type))
        .filter((ticket) => !statusFilter.length || statusFilter.includes(ticket.status))
        .filter((ticket) => !priorityFilter.length || (
            ticket.priority_level !== null
            && ticket.priority_level !== undefined
            && priorityFilter.includes(ticket.priority_level)
        ))
        .filter((ticket) => !estimateFilter.length || estimateFilter.includes(
            ticket.estimate_points === null
                ? "not-estimated"
                : String(ticket.estimate_points)
        ))
        .filter((ticket) => !searchTerm
            || ticket.title.toLowerCase().includes(searchTerm)
            || ticket.description.toLowerCase().includes(searchTerm)); */
    // This component only displays the results returned by the API.
    const backlogTickets = tickets;
    const overviewFilterCount = typeFilter.length
        + statusFilter.length
        + estimateFilter.length
        + priorityFilter.length;
    const sprintDateRangeIsInvalid = Boolean(
        sprintDateFrom && sprintDateTo && sprintDateFrom > sprintDateTo
    );
    const sprintSearchTerm = sprintNameSearch.trim().toLowerCase();
    const currentAndFutureSprints = sprints.filter(isCurrentOrFutureSprint);
    const filteredSprints = sprintDateRangeIsInvalid
        ? []
        : currentAndFutureSprints.filter((sprint) =>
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

        onMoveTicket(
            dragged.ticketId,
            destinationSprintId,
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
                            aria-label="Filter backlog"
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
                                <div className={`${ticketCardStyles.cardTop} ${styles.overviewCardTop}`}>
                                    <span className={ticketCardStyles.ticketId}>#{ticket.id}</span>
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
                                    {canPlanSprint && (
                                        <span className={styles.dragIcon} aria-hidden="true">
                                            <GripVerticalIcon size={15} />
                                        </span>
                                    )}
                                </div>
                                <div className={ticketCardStyles.cardMeta}>
                                    <strong className={ticketCardStyles.points}>
                                        {ticket.estimate_points === null
                                            ? "Not estimated"
                                            : `${ticket.estimate_points} pts`}
                                    </strong>
                                    <span className={[
                                        styles.statusBadge,
                                        canPlanSprint ? styles.statusBadgeBeforeDrag : "",
                                    ].filter(Boolean).join(" ")}>
                                        {ticket.status.replace(/_/g, " ")}
                                    </span>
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
                                                disabled={savingTicketIds.includes(ticket.id)}
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    onAssignTeams(ticket);
                                                }}
                                            >
                                                +
                                            </button>
                                        )}
                                        {ticket.teams.length
                                            ? ticket.teams.map((teamId) => {
                                                const teamName = getTeamName(teamId, allTeams);
                                                return (
                                                    <span className={styles.overviewTeamChip} key={teamId}>
                                                        <span className={styles.overviewTeamName} title={teamName}>
                                                            {teamName}
                                                        </span>
                                                        {canEditTeams && (
                                                            <button
                                                                type="button"
                                                                aria-label={`Remove ${teamName} from ${ticket.title}`}
                                                                disabled={savingTicketIds.includes(ticket.id)}
                                                                onClick={(event) => {
                                                                    event.stopPropagation();
                                                                    onRemoveTeamAssignment(ticket.id, teamId);
                                                                }}
                                                            >
                                                                ×
                                                            </button>
                                                        )}
                                                    </span>
                                                );
                                            })
                                            : <span title="Unassigned">Unassigned</span>}
                                    </div>
                                </div>
                            </TicketCard>
                        ))}
                        {isLoaded && !backlogTickets.length && (
                        <p className={styles.emptyState}>
                            {overviewFilterCount > 0 || search.trim().length > 0
                                ? "No backlog tickets match these filters."
                                : "No tickets left in the backlog."}
                        </p>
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
                    estimateFilter={estimateFilter}
                    onEstimateFilterChange={onEstimateFilterChange}
                    estimateValues={availableEstimateValues}
                    priorityFilter={priorityFilter}
                    onPriorityFilterChange={onPriorityFilterChange}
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
                        <div className={styles.sprintDateFilters}>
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
                    </div>
                    {sprintDateRangeIsInvalid && (
                        <p className={styles.sprintDateError} role="alert">
                            The end date must be on or after the start date.
                        </p>
                    )}
                    <div className={styles.sprintCarousel} aria-label="Sprint carousel">
                        {filteredSprints.map((sprint) => {
                        const planned = plannedBySprint[sprint.id] ?? [];
                        const plannedPoints = planned.reduce(
                            (total, item) => total + (item.ticket.estimate_points ?? 0),
                            0
                        );
                        const capacity = capacityBySprint[sprint.id] ?? 0;
                        const planningLocked = planningLockedBySprint[sprint.id] === true;
                        const showSprintLifecycleStatus = sprint.status !== "Planning";
                        const canDragSprintTickets = canPlanSprint && !planningLocked;
                        const canChangeSprintTeams = canEditTeams && !planningLocked;
                        return (
                            <Column
                                key={sprint.id}
                                title={sprint.name}
                                className={styles.sprintColumn}
                                ariaLabel={sprint.name}
                                emptyMessage={isLoaded && planned.length === 0 ? "No tickets here" : undefined}
                                headerContent={
                                    <button
                                        type="button"
                                        className={styles.sprintColumnTitle}
                                        onClick={() => onSelectSprint(sprint.id)}
                                    >
                                        <div className={styles.sprintColumnInfo}>
                                            <strong title={sprint.name}>{sprint.name}</strong>
                                            <span>{formatSprintDate(sprint.startDate)} - {formatSprintDate(sprint.endDate)}</span>
                                        </div>
                                        <div className={styles.sprintCapacityMetric}>
                                            <div>
                                                <span>Planned/Capacity</span>
                                                <strong className={plannedPoints > capacity ? styles.overCapacity : ""}>
                                                    {isLoaded
                                                        ? `${plannedPoints} / ${capacity} pts`
                                                        : "–"}
                                                </strong>
                                            </div>
                                            <div className={styles.sprintCapacityTrack}>
                                                <span
                                                    className={plannedPoints > capacity ? styles.overCapacityBar : ""}
                                                    style={{
                                                        width: `${capacity
                                                            ? Math.min(plannedPoints / capacity * 100, 100)
                                                            : plannedPoints ? 100 : 0}%`,
                                                    }}
                                                />
                                            </div>
                                        </div>
                                        <div className={styles.sprintColumnActions}>
                                            <div className={styles.sprintStatusChips}>
                                                <span className={`${styles.sprintStatusChip} ${planningLocked
                                                    ? styles.planningClosedStatus
                                                    : styles.planningOpenStatus}`}>
                                                    {planningLocked ? "Planning Closed" : "Planning"}
                                                </span>
                                                {showSprintLifecycleStatus && (
                                                    <span className={`${styles.sprintStatusChip} ${styles.sprintLifecycleStatus}`}>
                                                        {sprint.status}
                                                    </span>
                                                )}
                                            </div>
                                            <span aria-hidden="true">›</span>
                                        </div>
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
                                        <div className={`${ticketCardStyles.cardTop} ${styles.overviewCardTop}`}>
                                            <span className={ticketCardStyles.ticketId}>#{ticket.id}</span>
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
                                            {canDragSprintTickets && (
                                                <span className={styles.dragIcon} aria-hidden="true">
                                                    <GripVerticalIcon size={15} />
                                                </span>
                                            )}
                                        </div>
                                        <div className={ticketCardStyles.cardMeta}>
                                            <strong className={ticketCardStyles.points}>
                                                {ticket.estimate_points === null
                                                    ? "Not estimated"
                                                    : `${ticket.estimate_points} pts`}
                                            </strong>
                                            <span className={[
                                                styles.statusBadge,
                                                canDragSprintTickets ? styles.statusBadgeBeforeDrag : "",
                                            ].filter(Boolean).join(" ")}>
                                                {ticket.status.replace(/_/g, " ")}
                                            </span>
                                        </div>
                                        <TicketCardTitle title={ticket.title} />
                                        <div className={ticketCardStyles.cardFooter}>
                                            <div className={`${styles.overviewTicketTeams} ${styles.overviewSprintTicketTeams}`}>
                                                {ticket.teams.length
                                                    ? ticket.teams.map((teamId) => {
                                                        const teamName = getTeamName(teamId, allTeams);
                                                        return (
                                                            <span className={styles.overviewTeamChip} key={teamId}>
                                                                <span className={styles.overviewTeamName} title={teamName}>
                                                                    {teamName}
                                                                </span>
                                                                {canChangeSprintTeams && (
                                                                    <button
                                                                        type="button"
                                                                        aria-label={`Remove ${teamName} from ${ticket.title}`}
                                                                        disabled={savingTicketIds.includes(ticket.id)}
                                                                        onClick={(event) => {
                                                                            event.stopPropagation();
                                                                            onRemoveTeamAssignment(ticket.id, teamId);
                                                                        }}
                                                                    >
                                                                        ×
                                                                    </button>
                                                                )}
                                                            </span>
                                                        );
                                                    })
                                                    : <span title="Unassigned">Unassigned</span>}
                                            </div>
                                        </div>
                                    </TicketCard>
                                ))}
                            </Column>
                        );
                        })}
                        {isLoaded && !currentAndFutureSprints.length && (
                            <p className={styles.emptyState}>No current or future sprints.</p>
                        )}
                        {currentAndFutureSprints.length > 0
                            && !sprintDateRangeIsInvalid
                            && !filteredSprints.length && (
                            <p className={styles.emptyState}>No sprints match these filters.</p>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
