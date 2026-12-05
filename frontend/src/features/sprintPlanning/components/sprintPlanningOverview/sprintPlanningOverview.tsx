import { useRef, useState, type DragEvent } from "react";

import Button from "../../../../components/button/Button";
import { CloseIcon, FilterIcon, SearchIcon } from "../../../../components/icons/Icons";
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
    onMoveTicket: (
        ticketId: number,
        destinationSprintId: number | null,
        teamIds?: number[],
        sourceSprintId?: number | null
    ) => void;
}

interface SprintColumnFilters {
    search: string;
    type: string;
    status: string;
    team: string;
}

const emptySprintColumnFilters: SprintColumnFilters = {
    search: "",
    type: "",
    status: "",
    team: "",
};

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
    filterOpen,
    onCloseFilter,
    onTypeFilterChange,
    onStatusFilterChange,
    onCreateSprint,
    onSelectSprint,
    onViewTicket,
    onAssignTeams,
    onMoveTicket,
}: SprintPlanningOverviewProps) {
    const filterButtonRef = useRef<HTMLButtonElement>(null);
    const sprintFilterButtonRefs = useRef(new Map<number, HTMLButtonElement>());
    const [sprintColumnFilters, setSprintColumnFilters] =
        useState<Record<number, SprintColumnFilters>>({});
    const [openSprintFilterId, setOpenSprintFilterId] = useState<number | null>(null);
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
    const filteredSprints = sprintDateRangeIsInvalid
        ? []
        : sprints.filter((sprint) =>
            sprint.name.toLowerCase().includes(sprintNameSearch.trim().toLowerCase())
            && (!sprintDateFrom || sprint.endDate >= sprintDateFrom)
            && (!sprintDateTo || sprint.startDate <= sprintDateTo)
        );
    const updateSprintColumnFilter = (
        sprintId: number,
        key: keyof SprintColumnFilters,
        value: string
    ) => {
        setSprintColumnFilters((current) => ({
            ...current,
            [sprintId]: {
                ...(current[sprintId] ?? emptySprintColumnFilters),
                [key]: value,
            },
        }));
    };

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
                                    {ticket.priority_level ? (
                                        <span
                                            className={`${styles.priorityBadge} ${styles[ticket.priority_level.toLowerCase()]}`}
                                        >
                                            {formatLabel(ticket.priority_level)}
                                        </span>
                                    ) : "-"}
                                    <span
                                        className={`${styles.typeBadge} ${styles[ticket.type.toLowerCase()]}`}
                                    >
                                        {ticket.type}
                                    </span>
                                    <span className={styles.statusBadge}>
                                        {ticket.status.replace(/_/g, " ")}
                                    </span>
                                    <span className={styles.pointsBadge}>{ticket.estimate_points} pts</span>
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
                        const filters = sprintColumnFilters[sprint.id] ?? emptySprintColumnFilters;
                        const sprintFilterCount = Number(Boolean(filters.type))
                            + Number(Boolean(filters.status))
                            + Number(Boolean(filters.team));
                        const sprintSearchTerm = filters.search.trim().toLowerCase();
                        const filteredPlanned = planned.filter(({ ticket }) =>
                            (!filters.type || ticket.type === filters.type)
                            && (!filters.status || ticket.status === filters.status)
                            && (!filters.team || (filters.team === "unassigned"
                                ? !ticket.teams.length
                                : ticket.teams.includes(Number(filters.team))))
                            && (!sprintSearchTerm
                                || ticket.title.toLowerCase().includes(sprintSearchTerm)
                                || ticket.description.toLowerCase().includes(sprintSearchTerm)
                                || String(ticket.id).includes(sprintSearchTerm))
                        );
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
                                <div className={styles.sprintColumnHeader}>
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
                                    <button
                                        ref={(element) => {
                                            if (element) sprintFilterButtonRefs.current.set(sprint.id, element);
                                            else sprintFilterButtonRefs.current.delete(sprint.id);
                                        }}
                                        type="button"
                                        className={styles.filterButton}
                                        aria-label="Filter tickets"
                                        aria-expanded={openSprintFilterId === sprint.id}
                                        title={sprintFilterCount > 0
                                            ? `${sprintFilterCount} filters applied`
                                            : "Filter tickets"}
                                        onClick={() => setOpenSprintFilterId((current) =>
                                            current === sprint.id ? null : sprint.id
                                        )}
                                    >
                                        <span className={styles.filterIconWrapper} aria-hidden="true">
                                            <FilterIcon size={16} />
                                            {sprintFilterCount > 0 && (
                                                <span className={styles.filterCountBadge}>{sprintFilterCount}</span>
                                            )}
                                        </span>
                                        Filters
                                    </button>
                                </div>
                                <div
                                    className={`${styles.sprintSearchContainer} ${styles.panelSearchContainer}`}
                                >
                                    <span className={styles.sprintSearchIcon} aria-hidden="true">
                                        <SearchIcon size={16} />
                                    </span>
                                    <input
                                        className={styles.sprintSearchInput}
                                        type="text"
                                        value={filters.search}
                                        onChange={(event) =>
                                            updateSprintColumnFilter(sprint.id, "search", event.target.value)
                                        }
                                        placeholder="Search tickets..."
                                        aria-label={`Search ${sprint.name} tickets`}
                                    />
                                    {filters.search && (
                                        <button
                                            type="button"
                                            className={styles.clearSprintSearchButton}
                                            onClick={() =>
                                                updateSprintColumnFilter(sprint.id, "search", "")
                                            }
                                            aria-label={`Clear ${sprint.name} ticket search`}
                                        >
                                            <CloseIcon size={16} />
                                        </button>
                                    )}
                                </div>
                                <SprintPlanningFilters
                                    variant="sprint"
                                    isOpen={openSprintFilterId === sprint.id}
                                    anchorElement={sprintFilterButtonRefs.current.get(sprint.id) ?? null}
                                    onClose={() => setOpenSprintFilterId(null)}
                                    typeFilter={filters.type}
                                    onTypeFilterChange={(value) =>
                                        updateSprintColumnFilter(sprint.id, "type", value)
                                    }
                                    teamFilter={filters.team}
                                    onTeamFilterChange={(value) =>
                                        updateSprintColumnFilter(sprint.id, "team", value)
                                    }
                                    teams={teams}
                                    statusFilter={filters.status}
                                    onStatusFilterChange={(value) =>
                                        updateSprintColumnFilter(sprint.id, "status", value)
                                    }
                                />
                                <div className={styles.sprintColumnTickets}>
                                    {filteredPlanned.map(({ ticket }) => (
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
                                                {ticket.priority_level ? (
                                                    <span
                                                        className={`${styles.priorityBadge} ${styles[ticket.priority_level.toLowerCase()]}`}
                                                    >
                                                        {formatLabel(ticket.priority_level)}
                                                    </span>
                                                ) : "-"}
                                                <span
                                                    className={`${styles.typeBadge} ${styles[ticket.type.toLowerCase()]}`}
                                                >
                                                    {ticket.type}
                                                </span>
                                                <span className={styles.statusBadge}>
                                                    {ticket.status.replace(/_/g, " ")}
                                                </span>
                                                <span className={styles.pointsBadge}>{ticket.estimate_points} pts</span>
                                            </div>
                                            <div className={`${styles.overviewTicketTeams} ${styles.overviewSprintTicketTeams}`}>
                                                {ticket.teams.length
                                                    ? ticket.teams.map((teamId) => (
                                                        <span key={teamId}>
                                                            {teams.find((team) => team.id === teamId)?.name ?? `Team ${teamId}`}
                                                        </span>
                                                    ))
                                                    : <span>Unassigned</span>}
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
                                    {planned.length > 0 && !filteredPlanned.length && (
                                        <p className={styles.emptyState}>
                                            No tickets match these filters.
                                        </p>
                                    )}
                                </div>
                                <div className={styles.compactDropZone}>Drop ticket here</div>
                            </section>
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
