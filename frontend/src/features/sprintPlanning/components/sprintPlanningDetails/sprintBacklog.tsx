import { useRef } from "react";

import Column from "../../../../components/column/column";
import LoadingSpinner from "../../../../components/loadingSpinner/loadingSpinner";
import TicketCard, {
    getTicketCardPriorityClass,
    TicketCardTitle,
    ticketCardStyles,
} from "../../../../components/ticketCard/ticketCard";
import { FilterIcon } from "../../../../components/icons/Icons";
import type { BacklogTicket } from "../../../productBacklog/productBacklogTypes";
import type { PlannedTicket, PlanningTeam } from "../../sprintPlanningTypes";
import { getTeamName } from "../../sprintPlanningUtils";
import { formatLabel } from "../../../../utils/stringUtils";
import SprintPlanningFilters from "../sprintPlanningFilters/sprintPlanningFilters";
import styles from "./sprintPlanningDetails.module.css";

interface SprintBacklogProps {
    plannedTickets: PlannedTicket[];
    displayedTickets: PlannedTicket[];
    availableTeams: PlanningTeam[];
    allTeams: { id: number; name: string }[];
    canEditTeams: boolean;
    // Their teams can't be changed until the save is done.
    savingTicketIds: number[];
    planningLocked: boolean;
    statusFilter: string[];
    typeFilter: string[];
    teamFilter: string[];
    estimateFilter: string[];
    priorityFilter: string[];
    filterOpen: boolean;
    isLoaded: boolean;
    // True while the tickets for changed filters load.
    isFiltering: boolean;
    onCloseFilter: () => void;
    onStatusFilterChange: (value: string[]) => void;
    onTypeFilterChange: (value: string[]) => void;
    onTeamFilterChange: (value: string[]) => void;
    onEstimateFilterChange: (value: string[]) => void;
    onPriorityFilterChange: (value: string[]) => void;
    onOpenFilter: () => void;
    onViewTicket: (ticket: BacklogTicket) => void;
    onOpenTeamAssignment: (ticketId: number, teamIds: number[]) => void;
    onRemoveTeamAssignment: (ticketId: number, teamId: number) => void;
}

export default function SprintBacklog({
    plannedTickets,
    displayedTickets,
    availableTeams,
    allTeams,
    canEditTeams,
    savingTicketIds,
    planningLocked,
    statusFilter,
    typeFilter,
    teamFilter,
    estimateFilter,
    priorityFilter,
    filterOpen,
    isLoaded,
    isFiltering,
    onCloseFilter,
    onStatusFilterChange,
    onTypeFilterChange,
    onTeamFilterChange,
    onEstimateFilterChange,
    onPriorityFilterChange,
    onOpenFilter,
    onViewTicket,
    onOpenTeamAssignment,
    onRemoveTeamAssignment,
}: SprintBacklogProps) {
    // const [typeFilter, setTypeFilter] = useState<string[]>([]);
    // const [teamFilter, setTeamFilter] = useState<string[]>([]);
    // const [estimateFilter, setEstimateFilter] = useState<string[]>([]);
    // const [priorityFilter, setPriorityFilter] = useState<string[]>([]);
    const filterButtonRef = useRef<HTMLButtonElement>(null);
    const backlogFilterCount = typeFilter.length
        + statusFilter.length
        + teamFilter.length
        + estimateFilter.length
        + priorityFilter.length;
    
    // const filteredTickets = plannedTickets.filter(({ ticket, teamIds }) =>
    //     (!statusFilter.length || statusFilter.includes(ticket.status))
    //     && (!typeFilter.length || typeFilter.includes(ticket.type))
    //     && (!priorityFilter.length || (
    //         ticket.priority_level !== null
    //         && ticket.priority_level !== undefined
    //         && priorityFilter.includes(ticket.priority_level)
    //     ))
    //     && (!estimateFilter.length || estimateFilter.includes(
    //         ticket.estimate_points === null
    //             ? "not-estimated"
    //             : String(ticket.estimate_points)
    //     ))
    //     && (!teamFilter.length || teamFilter.some((team) => (
    //         team === "unassigned"
    //             ? teamIds.length === 0
    //             : teamIds.includes(Number(team))
    //     )))
    // );

    return (
        <Column
            title="Sprint Backlog"
            ariaLabel="Backlog items"
            headingId="backlog-heading"
            className={styles.sprintBacklogPanel}
            contentClassName={styles.sprintBacklogContent}
            headerActions={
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
            }
        >
            <SprintPlanningFilters
                variant="backlog"
                isOpen={filterOpen}
                anchorElement={filterButtonRef.current}
                onClose={onCloseFilter}
                typeFilter={typeFilter}
                onTypeFilterChange={onTypeFilterChange} 
                estimateFilter={estimateFilter}
                onEstimateFilterChange={onEstimateFilterChange}
                estimateValues={plannedTickets.map(({ ticket }) => ticket.estimate_points)}
                priorityFilter={priorityFilter}
                onPriorityFilterChange={onPriorityFilterChange}
                teamFilter={teamFilter}
                onTeamFilterChange={onTeamFilterChange}
                teams={availableTeams}
                statusFilter={statusFilter}
                onStatusFilterChange={onStatusFilterChange}
            />
            {/* Directly before the list, so it hides the old tickets. */}
            {isLoaded && isFiltering && (
                <LoadingSpinner page inBox quick label="Loading backlog tickets..." />
            )}
            <div className={styles.individualTicketList}>
                {displayedTickets.map(({ ticket, teamIds }) => (
                    <TicketCard
                        as="article"
                        key={ticket.id}
                        className={styles.detailedTicket}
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
                            <span className={styles.statusBadge}>{ticket.status.replace(/_/g, " ")}</span>
                        </div>
                        <TicketCardTitle title={ticket.title} />
                        {ticket.description?.trim() && (
                            <p className={styles.description}>{ticket.description}</p>
                        )}
                        <div className={ticketCardStyles.cardFooter}>
                            <div className={styles.teamChips}>
                                {canEditTeams && (
                                    <button
                                        type="button"
                                        className={styles.addTeamButton}
                                        aria-label={`Add teams to ${ticket.title}`}
                                        title={planningLocked ? "Open planning to change team assignments" : "Add teams"}
                                        disabled={planningLocked || savingTicketIds.includes(ticket.id)}
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            onOpenTeamAssignment(ticket.id, teamIds);
                                        }}
                                    >
                                        +
                                    </button>
                                )}
                                {teamIds.map((teamId) => {
                                    const teamName = getTeamName(teamId, allTeams);
                                    return (
                                        <span className={styles.teamChip} key={teamId}>
                                            {teamName}
                                            {canEditTeams && !planningLocked && (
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
                {isLoaded && !plannedTickets.length && (
                    <p className={styles.emptyState}>No tickets planned for this sprint.</p>
                )}
                {plannedTickets.length > 0 && !displayedTickets.length && (
                    <p className={styles.emptyState}>No sprint tickets match the selected filters.</p>
                )}
            </div>
        </Column>
    );
}
