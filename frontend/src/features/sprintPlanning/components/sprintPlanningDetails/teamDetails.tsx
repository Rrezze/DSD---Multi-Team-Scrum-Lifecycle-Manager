import { plannedPoints } from "../../sprintPlanningUtils";
import type { PlannedTicket, PlanningTeam } from "../../sprintPlanningTypes";
import styles from "./sprintPlanningDetails.module.css";

interface TeamDetailsProps {
    teams: PlanningTeam[];
    plannedTickets: PlannedTicket[];
}

export default function TeamDetails({ teams, plannedTickets }: TeamDetailsProps) {
    return (
        <section className={styles.teamDetailsPanel} aria-labelledby="team-details-heading">
            <div className={styles.panelHeading}>
                <h2 id="team-details-heading">Team Details</h2>
            </div>
            <div className={styles.teamDetailsList}>
                {teams.map((team) => {
                    const assigned = plannedPoints(plannedTickets, team.id);
                    const capacity = team.capacity_points;
                    const completed = plannedTickets
                        .filter((item) => item.teamIds.includes(team.id) && item.ticket.status === "DONE")
                        .reduce((total, item) => total + item.ticket.estimate_points, 0);
                    const overCapacity = capacity !== null && assigned > capacity;

                    return (
                        <article key={team.id} className={styles.teamDetailCard}>
                            <strong>{team.name}</strong>
                            <div className={styles.teamMetric}>
                                <span>Assigned Load</span>
                                <span className={overCapacity ? styles.overCapacity : ""}>
                                    {assigned}/{capacity ?? "—"}
                                </span>
                            </div>
                            <div className={styles.progressTrack}>
                                <span
                                    className={overCapacity ? styles.overCapacityBar : ""}
                                    style={{
                                        width: `${capacity
                                            ? Math.min(assigned / capacity * 100, 100)
                                            : assigned ? 100 : 0}%`,
                                    }}
                                />
                            </div>
                            <div className={styles.teamMetric}>
                                <span>Progress</span>
                                <span>{completed}/{assigned}</span>
                            </div>
                            <div className={styles.progressTrack}>
                                <span style={{
                                    width: `${assigned ? Math.min(completed / assigned * 100, 100) : 0}%`,
                                }} />
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
