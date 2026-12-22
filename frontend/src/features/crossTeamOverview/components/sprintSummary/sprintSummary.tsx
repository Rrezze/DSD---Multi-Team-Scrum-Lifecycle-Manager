import { Link } from "react-router-dom";
import { ArrowDownIcon, CalendarIcon } from "../../../../components/icons/Icons";
import type { SprintOverview } from "../../crossTeamOverviewTypes";
import styles from "./sprintSummary.module.css";

export default function SprintSummary({ sprint }: { sprint: SprintOverview }) {
    return (
        <section className={styles.summary} aria-label="Sprint workload">
            <div className={styles.dates}>
                <CalendarIcon size={19} />
                <strong>{sprint.dates}</strong>
                <span>· {sprint.duration}</span>
                <span className={styles[sprint.status]}>{sprint.status}</span>
            </div>
            <div className={styles.metric}>
                Done
                <strong>{sprint.done} pts</strong>
            </div>
            <div className={styles.metric}>
                In progress
                <strong>{sprint.inProgress} pts</strong>
            </div>
            <Link to="/sprints" className={styles.metric} title="Open Sprint Planning">
                Unassigned
                <strong>{sprint.unassigned} pts</strong>
                <ArrowDownIcon size={17} />
            </Link>
        </section>
    );
}
