import type { PlannedTicket, PlanningTeam } from "../../sprintPlanningTypes";
import { formatLabel } from "../../../../utils/stringUtils";
import styles from "./sprintPlanningDetails.module.css";

interface SprintBacklogProps {
    plannedTickets: PlannedTicket[];
    availableTeams: PlanningTeam[];
    canPlanSprint: boolean;
    planningLocked: boolean;
    statusFilter: string;
    onOpenFilter: () => void;
    onOpenTeamAssignment: (ticketId: number, teamIds: number[]) => void;
    onRemoveTeamAssignment: (ticketId: number, teamId: number, teamIds: number[]) => void;
}

export default function SprintBacklog({
    plannedTickets,
    availableTeams,
    canPlanSprint,
    planningLocked,
    statusFilter,
    onOpenFilter,
    onOpenTeamAssignment,
    onRemoveTeamAssignment,
}: SprintBacklogProps) {
    const filteredTickets = plannedTickets.filter(({ ticket }) =>
        !statusFilter || ticket.status === statusFilter
    );

    return (
        <section
            className={styles.sprintBacklogPanel}
            aria-labelledby="backlog-heading"
            aria-label="Backlog items"
        >
            <div className={styles.panelHeading}>
                <h2 id="backlog-heading">Sprint Backlog</h2>
                <button type="button" className={styles.filterButton} onClick={onOpenFilter}>
                    Filters
                </button>
            </div>
            <div className={styles.individualTicketList}>
                {filteredTickets.map(({ ticket, teamIds }) => (
                    <article key={ticket.id} className={styles.detailedTicket}>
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
                                    onClick={() => onOpenTeamAssignment(ticket.id, teamIds)}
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
                                                onClick={() => onRemoveTeamAssignment(ticket.id, teamId, teamIds)}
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
                    <p className={styles.emptyState}>No sprint tickets match this filter.</p>
                )}
            </div>
        </section>
    );
}
