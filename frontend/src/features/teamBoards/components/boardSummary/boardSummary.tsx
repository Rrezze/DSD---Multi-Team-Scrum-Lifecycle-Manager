import { CalendarIcon } from "../../../../components/icons/Icons";
import type { BoardSprint, BoardTeam, BoardTicket } from "../../teamBoardsTypes";
import styles from "./boardSummary.module.css";

interface BoardSummaryProps {
    team: BoardTeam;
    sprint: BoardSprint;
    tickets: BoardTicket[];
}

export default function BoardSummary({
    team,
    sprint,
    tickets,
}: BoardSummaryProps) {
    const plannedPoints = tickets.reduce(
        (total, ticket) => total + (ticket.estimatePoints ?? 0),
        0
    );
    const donePoints = tickets
        .filter((ticket) => ticket.status === "DONE")
        .reduce((total, ticket) => total + (ticket.estimatePoints ?? 0), 0);
    const capacityLimit = Math.max(team.availablePoints, 1);
    const durationLabel = sprint.durationDays % 7 === 0
        ? `${sprint.durationDays / 7} ${sprint.durationDays === 7 ? "week" : "weeks"}`
        : `${sprint.durationDays} ${sprint.durationDays === 1 ? "day" : "days"}`;

    return (
        <section className={styles.summary} aria-label="Sprint summary">
            <div className={styles.sprintDetails}>
                <div className={styles.sprintDates}>
                    <span className={styles.calendarIcon} aria-hidden="true">
                        <CalendarIcon size={16} />
                    </span>
                    <span>
                        {sprint.startDate} – {sprint.endDate}
                    </span>
                    <span className={styles.separator}>·</span>
                    <span>{durationLabel}</span>
                    <span className={styles.separator}>·</span>
                    <span className={styles.sprintState}>{sprint.state}</span>
                </div>
            </div>

            <div className={styles.metric}>
                <div className={styles.metricHeading}>
                    <span>Progress · done / planned</span>
                    <strong>
                        {donePoints} / {plannedPoints} pts
                    </strong>
                </div>
                <div
                    className={styles.progressTrack}
                    role="progressbar"
                    aria-label="Sprint progress"
                    aria-valuemin={0}
                    aria-valuemax={plannedPoints || 1}
                    aria-valuenow={donePoints}
                >
                    <span
                        className={styles.progressFill}
                        style={{
                            width: plannedPoints
                                ? `${(donePoints / plannedPoints) * 100}%`
                                : "0%",
                        }}
                    />
                </div>
                <span className={styles.metricFootnote}>
                    {plannedPoints
                        ? `${Math.round((donePoints / plannedPoints) * 100)}% done`
                        : "No planned points"}
                </span>
            </div>

            <div className={styles.metric}>
                <div className={styles.metricHeading}>
                    <span>Capacity · planned / available</span>
                    <strong>
                        {plannedPoints} / {team.availablePoints} pts
                    </strong>
                </div>
                <div
                    className={styles.capacityTrack}
                    role="progressbar"
                    aria-label="Team capacity used"
                    aria-valuemin={0}
                    aria-valuemax={capacityLimit}
                    aria-valuenow={Math.min(plannedPoints, capacityLimit)}
                >
                    <span
                        className={styles.capacityFill}
                        style={{
                            width: team.availablePoints
                                ? `${Math.min(100, (plannedPoints / team.availablePoints) * 100)}%`
                                : "0%",
                        }}
                    />
                </div>
                <span className={styles.metricFootnote}>
                    {Math.max(0, team.availablePoints - plannedPoints)} pts free
                </span>
            </div>
        </section>
    );
}
