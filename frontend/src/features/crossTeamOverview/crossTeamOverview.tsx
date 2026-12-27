import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import Button from "../../components/button/Button";
import Dropdown from "../../components/dropdown/dropdown";
import { useAuth } from "../authentication/authContext";
import SharedTickets from "./components/sharedTickets/sharedTickets";
import SprintSummary from "./components/sprintSummary/sprintSummary";
import TeamProgress from "./components/teamProgress/teamProgress";
import useCrossTeamOverview from "./useCrossTeamOverview";
import styles from "./crossTeamOverview.module.css";

export default function CrossTeamOverview() {
    const { permissions } = useAuth();
    const navigate = useNavigate();
    const focusHeading = useLocation().state?.fromLogin === true;
    const headingRef = useRef<HTMLHeadingElement>(null);
    const { sprints, sprint, overview, error, retry, showLoading, isUpdating, showUpdating, selectSprint } = useCrossTeamOverview();

    useEffect(() => {
        document.title = "Cross-Team Overview | Multi-Team Scrum";
        if (focusHeading) headingRef.current?.focus();
    }, [focusHeading]);

    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <h1 ref={headingRef} tabIndex={-1}>Cross-Team Overview</h1>
                {sprints && sprint && (
                    <Dropdown
                        label="Sprint"
                        placeholder="Choose sprint"
                        className={styles.selector}
                        options={sprints.map(({ id, name }) => ({ label: name, value: String(id) }))}
                        value={[String(sprint.id)]}
                        onChange={values => selectSprint(values[0])}
                    />
                )}
            </header>
            {error ? (
                <div className={styles.empty} role="alert">
                    <p>{error}</p>
                    <Button variant="secondary" onClick={retry}>Retry</Button>
                </div>
            ) : overview ? (
                <>
                    {isUpdating && <p role="status" className={styles.updating} data-visible={showUpdating}>Updating sprint overview...</p>}
                    <div className={styles.content} aria-busy={isUpdating} inert={isUpdating} data-updating={showUpdating}>
                        <SprintSummary sprint={overview} />
                        <TeamProgress
                            key={`teams-${overview.id}`}
                            sprintId={overview.id}
                            teams={overview.teams}
                            upcoming={overview.status === "Upcoming"}
                        />
                        <SharedTickets
                            key={overview.id}
                            tickets={overview.tickets}
                            teams={overview.teams}
                            finished={overview.status === "Finished"}
                            isUpdating={isUpdating}
                        />
                    </div>
                </>
            ) : sprints?.length === 0 ? (
                <section className={styles.empty}>
                    <h2>No sprints yet</h2>
                    <p className="page-description">Team progress will appear here once a sprint is created.</p>
                    {permissions.canCreateSprints && (
                        <Button onClick={() => navigate("/sprints")}>Create sprint</Button>
                    )}
                </section>
            ) : showLoading && <p role="status">Loading sprint overview...</p>}
        </div>
    );
}
