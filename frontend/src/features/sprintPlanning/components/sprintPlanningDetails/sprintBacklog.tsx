import { useRef, useState } from "react";

import { CloseIcon, FilterIcon, SearchIcon } from "../../../../components/icons/Icons";
import type { BacklogTicket } from "../../../productBacklog/productBacklogTypes";
import type { PlannedTicket, PlanningTeam } from "../../sprintPlanningTypes";
import { formatLabel } from "../../../../utils/stringUtils";
import SprintPlanningFilters from "../sprintPlanningFilters/sprintPlanningFilters";
import styles from "./sprintPlanningDetails.module.css";

interface SprintBacklogProps {
    plannedTickets: PlannedTicket[];
    availableTeams: PlanningTeam[];
    canPlanSprint: boolean;
    planningLocked: boolean;
    statusFilter: string;
    filterOpen: boolean;
    onCloseFilter: () => void;
    onStatusFilterChange: (value: string) => void;
    onOpenFilter: () => void;
    onViewTicket: (ticket: BacklogTicket) => void;
    onOpenTeamAssignment: (ticketId: number, teamIds: number[]) => void;
    onRemoveTeamAssignment: (ticketId: number, teamId: number, teamIds: number[]) => void;
}

export default function SprintBacklog({
    plannedTickets,
    availableTeams,
    canPlanSprint,
    planningLocked,
    statusFilter,
    filterOpen,
    onCloseFilter,
    onStatusFilterChange,
    onOpenFilter,
    onViewTicket,
    onOpenTeamAssignment,
    onRemoveTeamAssignment,
}: SprintBacklogProps) {
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("");
    const [teamFilter, setTeamFilter] = useState("");
    const filterButtonRef = useRef<HTMLButtonElement>(null);
    const searchTerm = search.trim().toLowerCase();
    const backlogFilterCount = Number(Boolean(typeFilter))
        + Number(Boolean(statusFilter))
        + Number(Boolean(teamFilter));
    const filteredTickets = plannedTickets.filter(({ ticket, teamIds }) =>
        (!statusFilter || ticket.status === statusFilter)
        && (!typeFilter || ticket.type === typeFilter)
        && (!teamFilter || (teamFilter === "unassigned"
            ? teamIds.length === 0
            : teamIds.includes(Number(teamFilter))))
        && (!searchTerm
            || ticket.title.toLowerCase().includes(searchTerm)
            || ticket.description.toLowerCase().includes(searchTerm)
            || String(ticket.id).includes(searchTerm))
    );

    return (
        <section
            className={styles.sprintBacklogPanel}
            aria-labelledby="backlog-heading"
            aria-label="Backlog items"
        >
            <div className={styles.panelHeading}>
                <h2 id="backlog-heading">Sprint Backlog</h2>
                <button
                    ref={filterButtonRef}
                    type="button"
                    className={styles.filterButton}
                    title={backlogFilterCount > 0
                        ? `${backlogFilterCount} filters applied`
                        : "Filter backlog"}
                    onClick={filterOpen ? onCloseFilter : onOpenFilter}
                >
                    <span className={styles.filterIconWrapper} aria-hidden="true">
                        <FilterIcon size={16} />
                        {backlogFilterCount > 0 && (
                            <span className={styles.filterCountBadge}>{backlogFilterCount}</span>
                        )}
                    </span>
                    Filters
                </button>
            </div>
            <SprintPlanningFilters
                variant="backlog"
                isOpen={filterOpen}
                anchorElement={filterButtonRef.current}
                onClose={onCloseFilter}
                typeFilter={typeFilter}
                onTypeFilterChange={setTypeFilter}
                teamFilter={teamFilter}
                onTeamFilterChange={setTeamFilter}
                teams={availableTeams}
                statusFilter={statusFilter}
                onStatusFilterChange={onStatusFilterChange}
            />
            <div className={styles.ticketSearch}>
                <div className={styles.searchContainer}>
                    <span className={styles.searchIcon} aria-hidden="true">
                        <SearchIcon size={16} />
                    </span>
                    <input
                        className={styles.searchInput}
                        type="text"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search tickets..."
                        aria-label="Search sprint tickets"
                    />
                    {search && (
                        <button
                            type="button"
                            className={styles.clearSearchButton}
                            onClick={() => setSearch("")}
                            aria-label="Clear sprint ticket search"
                        >
                            <CloseIcon size={16} />
                        </button>
                    )}
                </div>
            </div>
            <div className={styles.individualTicketList}>
                {filteredTickets.map(({ ticket, teamIds }) => (
                    <article
                        key={ticket.id}
                        className={styles.detailedTicket}
                        onClick={() => onViewTicket(ticket)}
                    >
                        <div className={styles.detailedTicketTop}>
                            <strong>
                                <span className={styles.ticketId}>#{ticket.id}</span> {ticket.title}
                            </strong>
                            <div className={styles.ticketBadges}>
                                <span className={styles.pointsBadge}>{ticket.estimate_points} pts</span>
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
                                <span className={styles.statusBadge}>{ticket.status.replace(/_/g, " ")}</span>
                            </div>
                        </div>
                        <p>{ticket.description || "No description provided."}</p>
                        <div className={styles.teamChips}>
                            {canPlanSprint && (
                                <button
                                    type="button"
                                    className={styles.addTeamButton}
                                    aria-label={`Add teams to ${ticket.title}`}
                                    title={planningLocked ? "Open planning to change team assignments" : "Add teams"}
                                    disabled={planningLocked}
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        onOpenTeamAssignment(ticket.id, teamIds);
                                    }}
                                >
                                    +
                                </button>
                            )}
                            {teamIds.map((teamId) => {
                                const team = availableTeams.find((candidate) => candidate.id === teamId);
                                const teamName = team?.name ?? `Team ${teamId}`;
                                return (
                                    <span className={styles.teamChip} key={teamId}>
                                        {teamName}
                                        {canPlanSprint && !planningLocked && (
                                            <button
                                                type="button"
                                                aria-label={`Remove ${teamName} from ${ticket.title}`}
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    onRemoveTeamAssignment(ticket.id, teamId, teamIds);
                                                }}
                                            >
                                                ×
                                            </button>
                                        )}
                                    </span>
                                );
                            })}
                        </div>
                    </article>
                ))}
                {!plannedTickets.length && (
                    <p className={styles.emptyState}>No tickets planned for this sprint.</p>
                )}
                {plannedTickets.length > 0 && !filteredTickets.length && (
                    <p className={styles.emptyState}>No sprint tickets match your search and filters.</p>
                )}
            </div>
        </section>
    );
}
