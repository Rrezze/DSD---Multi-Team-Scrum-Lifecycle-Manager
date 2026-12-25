import { Link } from "react-router-dom";
import { ArrowDownIcon, CalendarIcon } from "../../../../components/icons/Icons";
import type { SprintOverview } from "../../crossTeamOverviewTypes";
import styles from "./sprintSummary.module.css";

export default function SprintSummary({ sprint }: { sprint: SprintOverview }) {
    // Sprint Planning only lists current and future sprints.
    const finished = sprint.status === "Finished";
    const target = finished ? `/boards?sprint=${sprint.id}` : `/sprints?sprint=${sprint.id}`;
    const title = finished ? "Open finished sprint boards" : "Open Sprint Planning";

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
            <Link to={target} className={styles.metric} title={title}>
                Unassigned
                <strong>{sprint.unassigned} pts</strong>
                <ArrowDownIcon size={17} />
            </Link>
        </section>
    );
}
