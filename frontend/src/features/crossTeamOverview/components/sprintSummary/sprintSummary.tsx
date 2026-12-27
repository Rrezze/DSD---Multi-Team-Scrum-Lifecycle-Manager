import { Link } from "react-router-dom";
import { ArrowDownIcon, CalendarIcon } from "../../../../components/icons/Icons";
import type { SprintOverview } from "../../crossTeamOverviewTypes";
import styles from "./sprintSummary.module.css";

export default function SprintSummary({ sprint }: { sprint: SprintOverview }) {
    // Sprint Planning only lists current and future sprints.
    const finished = sprint.status === "Finished";
    const target = finished ? `/boards?sprint=${sprint.id}` : `/sprints?sprint=${sprint.id}`;
    const title = finished ? "Open finished sprint boards" : "Open Sprint Planning";
    const unassignedSummary = `${sprint.unassignedCount} ${sprint.unassignedCount === 1 ? "ticket" : "tickets"} · ${sprint.unassigned} pts`;

    return (
        <section className={styles.summary} aria-label="Sprint workload">
            <Link to={target} title={title} className={styles.dates}>
                <CalendarIcon size={19} />
                <strong>{sprint.dates}</strong>
                <span>· {sprint.duration}</span>
                <span className={styles[sprint.status]}>{sprint.status}</span>
            </Link>
            <div className={styles.metric}>
                Done
                <strong>{sprint.done} pts</strong>
            </div>
            <div className={styles.metric}>
                In progress
                <strong>{sprint.inProgress} pts</strong>
            </div>
            {finished ? (
                <div className={`${styles.metric} ${styles.unassigned}`}>
                    Unassigned
                    <strong>{unassignedSummary}</strong>
                </div>
            ) : (
                <Link
                    to="/sprints?view=overview"
                    className={`${styles.metric} ${styles.unassigned}`}
                    title="Open Sprint Planning Overview"
                    aria-label={`Unassigned: ${unassignedSummary}`}
                >
                    Unassigned
                    <strong>{unassignedSummary}</strong>
                    <ArrowDownIcon size={17} />
                </Link>
            )}
        </section>
    );
}
