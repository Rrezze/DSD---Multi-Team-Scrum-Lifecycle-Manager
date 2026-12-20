import { useState } from "react";

import Column from "../../../../components/column/column";
import { CloseIcon, SearchIcon } from "../../../../components/icons/Icons";
import { plannedPoints } from "../../sprintPlanningUtils";
import type { PlannedTicket, PlanningTeam } from "../../sprintPlanningTypes";
import styles from "./sprintPlanningDetails.module.css";

interface TeamDetailsProps {
    teams: PlanningTeam[];
    plannedTickets: PlannedTicket[];
    isLoaded: boolean;
    planningLocked: boolean;
}

export default function TeamDetails({
    teams,
    plannedTickets,
    isLoaded,
    planningLocked,
}: TeamDetailsProps) {
    const [search, setSearch] = useState("");
    const searchTerm = search.trim().toLowerCase();
    const filteredTeams = teams.filter((team) =>
        team.name.toLowerCase().includes(searchTerm)
    );

    return (
        <Column
            title="Teams"
            headingId="teams-heading"
            contentClassName={styles.teamDetailsContent}
        >
            <div className={styles.teamSearch}>
                <div className={styles.searchContainer}>
                    <span className={styles.searchIcon} aria-hidden="true">
                        <SearchIcon size={16} />
                    </span>
                    <input
                        className={styles.searchInput}
                        type="text"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search teams..."
                        aria-label="Search teams"
                    />
                    {search && (
                        <button
                            type="button"
                            className={styles.clearSearchButton}
                            onClick={() => setSearch("")}
                            aria-label="Clear team search"
                        >
                            <CloseIcon size={16} />
                        </button>
                    )}
                </div>
            </div>
            <div className={styles.teamDetailsList}>
                {filteredTeams.map((team) => {
                    const assigned = plannedPoints(plannedTickets, team.id);
                    const capacity = team.capacity_points;
                    const completed = plannedTickets
                        .filter((item) => item.teamIds.includes(team.id) && item.ticket.status === "DONE")
                        .reduce((total, item) => total + (item.ticket.estimate_points ?? 0), 0);
                    const overCapacity = capacity !== null && assigned > capacity;

                    return (
                        <article key={team.id} className={styles.teamDetailCard}>
                            <strong>{team.name}</strong>
                            {/* load while planning is open, progress once it is closed */}
                            {!planningLocked && (<>
                            <div className={styles.teamMetric}>
                                <span>Assigned Load</span>
                                <span className={overCapacity ? styles.overCapacity : ""}>
                                    {assigned}/{capacity ?? "—"} pts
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
                            </>)}
                            {planningLocked && (<>
                            <div className={styles.teamMetric}>
                                <span>Progress</span>
                                <span>{completed}/{assigned} pts</span>
                            </div>
                            <div className={styles.progressTrack}>
                                <span style={{
                                    width: `${assigned ? Math.min(completed / assigned * 100, 100) : 0}%`,
                                }} />
                            </div>
                            </>)}
                        </article>
                    );
                })}
                {isLoaded && !teams.length && (
                    <p className={styles.emptyState}>No teams assigned to this sprint.</p>
                )}
                {teams.length > 0 && !filteredTeams.length && (
                    <p className={styles.emptyState}>No teams match your search.</p>
                )}
            </div>
        </Column>
    );
}
