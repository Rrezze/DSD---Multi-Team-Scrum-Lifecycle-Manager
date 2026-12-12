import { useRef, useState } from "react";

import Column from "../../../../components/column/column";
import TicketCard, {
    getTicketCardPriorityClass,
    TicketCardTitle,
    ticketCardStyles,
} from "../../../../components/ticketCard/ticketCard";
import { FilterIcon } from "../../../../components/icons/Icons";
import type { BacklogTicket } from "../../../productBacklog/productBacklogTypes";
import type { PlannedTicket, PlanningTeam } from "../../sprintPlanningTypes";
import { formatLabel } from "../../../../utils/stringUtils";
import SprintPlanningFilters from "../sprintPlanningFilters/sprintPlanningFilters";
import styles from "./sprintPlanningDetails.module.css";

interface SprintBacklogProps {
    plannedTickets: PlannedTicket[];
    availableTeams: PlanningTeam[];
    canEditTeams: boolean;
    planningLocked: boolean;
    statusFilter: string[];
    filterOpen: boolean;
    isLoaded: boolean;
    onCloseFilter: () => void;
    onStatusFilterChange: (value: string[]) => void;
    onOpenFilter: () => void;
    onViewTicket: (ticket: BacklogTicket) => void;
    onOpenTeamAssignment: (ticketId: number, teamIds: number[]) => void;
    onRemoveTeamAssignment: (ticketId: number, teamId: number, teamIds: number[]) => void;
}

export default function SprintBacklog({
    plannedTickets,
    availableTeams,
    canEditTeams,
    planningLocked,
    statusFilter,
    filterOpen,
    isLoaded,
    onCloseFilter,
    onStatusFilterChange,
    onOpenFilter,
    onViewTicket,
    onOpenTeamAssignment,
    onRemoveTeamAssignment,
}: SprintBacklogProps) {
    const [typeFilter, setTypeFilter] = useState<string[]>([]);
    const [teamFilter, setTeamFilter] = useState<string[]>([]);
    const [estimateFilter, setEstimateFilter] = useState<string[]>([]);
    const [priorityFilter, setPriorityFilter] = useState<string[]>([]);
    const filterButtonRef = useRef<HTMLButtonElement>(null);
    const backlogFilterCount = typeFilter.length
        + statusFilter.length
        + teamFilter.length
        + estimateFilter.length
        + priorityFilter.length;
    const filteredTickets = plannedTickets.filter(({ ticket, teamIds }) =>
        (!statusFilter.length || statusFilter.includes(ticket.status))
        && (!typeFilter.length || typeFilter.includes(ticket.type))
        && (!priorityFilter.length || (
            ticket.priority_level !== null
            && ticket.priority_level !== undefined
            && priorityFilter.includes(ticket.priority_level)
        ))
        && (!estimateFilter.length || estimateFilter.includes(
            ticket.estimate_points === null
                ? "not-estimated"
                : String(ticket.estimate_points)
        ))
        && (!teamFilter.length || teamFilter.some((team) => (
            team === "unassigned"
                ? teamIds.length === 0
                : teamIds.includes(Number(team))
        )))
    );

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
                onTypeFilterChange={setTypeFilter}
                estimateFilter={estimateFilter}
                onEstimateFilterChange={setEstimateFilter}
                estimateValues={plannedTickets.map(({ ticket }) => ticket.estimate_points)}
                priorityFilter={priorityFilter}
                onPriorityFilterChange={setPriorityFilter}
                teamFilter={teamFilter}
                onTeamFilterChange={setTeamFilter}
                teams={availableTeams}
                statusFilter={statusFilter}
                onStatusFilterChange={onStatusFilterChange}
            />
            <div className={styles.individualTicketList}>
                {filteredTickets.map(({ ticket, teamIds }) => (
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
                                            {canEditTeams && !planningLocked && (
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
                {plannedTickets.length > 0 && !filteredTickets.length && (
                    <p className={styles.emptyState}>No sprint tickets match the selected filters.</p>
                )}
            </div>
        </Column>
    );
}
