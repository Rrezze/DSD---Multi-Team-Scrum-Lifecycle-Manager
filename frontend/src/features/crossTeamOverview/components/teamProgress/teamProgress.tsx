import { Link } from "react-router-dom";
import { ArrowDownIcon } from "../../../../components/icons/Icons";
import type { OverviewTeam } from "../../crossTeamOverviewTypes";
import styles from "./teamProgress.module.css";

interface TeamProgressProps {
    sprintId: number;
    teams: OverviewTeam[];
    upcoming: boolean;
}

export default function TeamProgress({ teams, upcoming, sprintId }: TeamProgressProps) {
    return (
        <section className={styles.section}>
            <h2 className={styles.title}>
                {upcoming ? "Team load" : "Team progress"}
                <span>{upcoming ? "Planned/Capacity" : "Done/Planned"}</span>
            </h2>
            <div className={styles.grid}>
                {teams.map(team => {
                    const value = upcoming ? team.planned : team.done;
                    const total = upcoming ? team.capacity : team.planned;
                    const over = upcoming && value > total;
                    const percent = total ? Math.round(value / total * 100) : 0;

                    return (
                        <Link key={team.id} to={`/boards?sprint=${sprintId}&team=${team.id}`} className={styles.card}
                            data-over={over} title="Open Team Boards">
                            <div>
                                <strong>{team.name}</strong>
                                <b>{value} / {total}</b>
                            </div>
                            <progress aria-label={team.name} max={total || 1} value={value} />
                            <div>
                                {over ? `Over capacity by ${value - total} pts` : upcoming
                                    ? `${percent}% planned`
                                    : `${percent}% done · ${Math.max(total - value, 0)} pts left`}
                                <ArrowDownIcon size={15} />
                            </div>
                        </Link>
                    );
                })}
            </div>
            {!teams.length && <p className="page-description">No teams in this sprint.</p>}
        </section>
    );
}
