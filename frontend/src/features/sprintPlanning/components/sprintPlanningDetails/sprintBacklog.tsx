import { useRef } from "react";

import Column from "../../../../components/column/column";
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
    isCollapsed: boolean;
    onToggleCollapse: () => void;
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
    isDeveloper: boolean;
    developerTeamId: number | null;
    onDragStart: (ticketId: number, sourceTeamId: number | null) => void;
    onDragEnd: () => void;
}

export default function SprintBacklog({
    isCollapsed,
    onToggleCollapse,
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
    isDeveloper,
    developerTeamId,
    onDragStart,
    onDragEnd,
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
    const unassignedCount = plannedTickets.filter(({ teamIds }) => teamIds.length === 0).length;
    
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
            headerContent={
                <div
                    className={styles.backlogHeader}
                    data-ticket-count={String(plannedTickets.length)}
                >
                    <div className={isCollapsed ? styles.collapsedBacklogHeading : ""}>
                        <h2 id="backlog-heading">Sprint Backlog</h2>
                        <span>{plannedTickets.length} tickets · {unassignedCount} unassigned</span>
                    </div>
                    <button
                        ref={filterButtonRef}
                        type="button"
                        className={styles.filterButton}
                        aria-label="Filter backlog"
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
                    </button>
                    <button
                        type="button"
                        className={styles.collapseButton}
                        aria-label={isCollapsed ? "Expand sprint backlog" : "Collapse sprint backlog"}
                        title={isCollapsed ? "Expand sprint backlog" : "Collapse sprint backlog"}
                        aria-expanded={!isCollapsed}
                        onClick={onToggleCollapse}
                    >
                        {isCollapsed ? "›" : "‹"}
                    </button>
                </div>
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
            <div className={`${styles.individualTicketList} ${isCollapsed ? styles.collapsedTicketList : ""}`}>
                {displayedTickets.map(({ ticket, teamIds }) => (
                    <TicketCard
                        as="article"
                        key={ticket.id}
                        className={styles.detailedTicket}
                        draggable={
                            canEditTeams
                            && !planningLocked
                            && !savingTicketIds.includes(ticket.id)
                            && (
                                !isDeveloper
                                || teamIds.length === 0
                                || teamIds.includes(developerTeamId ?? -1)
                            )
                        }
                        onClick={() => onViewTicket(ticket)}
                        onDragStart={(event) => {
                            event.dataTransfer.setData("text/plain", String(ticket.id));
                            event.dataTransfer.setData("application/x-scrumflow-source-team-id", "");
                            event.dataTransfer.effectAllowed = "move";
                            onDragStart(ticket.id, null);
                        }}
                        onDragEnd={onDragEnd}
                    >
                        <div className={ticketCardStyles.cardTop}>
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
                        </div>
                        <div className={ticketCardStyles.cardMeta}>
                            <strong className={ticketCardStyles.points}>
                                {ticket.estimate_points === null
                                    ? "Not estimated"
                                    : `${ticket.estimate_points} pts`}
                            </strong>
                            <span className={styles.statusBadge}>{ticket.status.replace(/_/g, " ")}</span>
                        </div>
                        <TicketCardTitle title={ticket.title} />
                        <div className={ticketCardStyles.cardFooter}>
                            <div className={styles.teamChips}>
                                {canEditTeams && (
                                    !isDeveloper
                                    || teamIds.length === 0
                                    || teamIds.includes(developerTeamId ?? -1)
                                ) && (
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
                                            <span className={styles.teamChipName} title={teamName}>
                                                {teamName}
                                            </span>
                                            {canEditTeams
                                                && !planningLocked
                                                && (
                                                    !isDeveloper
                                                    || teamId === developerTeamId
                                                    || teamIds.includes(developerTeamId ?? -1)
                                                ) && (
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
