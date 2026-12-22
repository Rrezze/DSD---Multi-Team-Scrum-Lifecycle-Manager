import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import Button from "../../components/button/Button";
import Dropdown from "../../components/dropdown/dropdown";
import { useAuth } from "../authentication/authContext";
import SharedTickets from "./components/sharedTickets/sharedTickets";
import SprintSummary from "./components/sprintSummary/sprintSummary";
import TeamProgress from "./components/teamProgress/teamProgress";
import { overviewSprints } from "./crossTeamOverviewData";
import type { SprintOverview } from "./crossTeamOverviewTypes";
import styles from "./crossTeamOverview.module.css";

interface CrossTeamOverviewProps {
    sprints?: SprintOverview[];
}

export default function CrossTeamOverview({
    sprints = overviewSprints,
}: CrossTeamOverviewProps) {
    const { permissions } = useAuth();
    const navigate = useNavigate();
    const [selection, setSelection] = useState("");
    const sprint = sprints.find(item => item.name === selection)
        ?? sprints.find(item => item.status === "Active")
        ?? sprints[0];

    useEffect(() => {
        document.title = "Cross-Team Overview | Multi-Team Scrum";
    }, []);

    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <h1>Cross-Team Overview</h1>
                {sprint && (
                    <Dropdown
                        label="Sprint"
                        placeholder="Choose sprint"
                        className={styles.selector}
                        options={sprints.map(({ name }) => ({ label: name, value: name }))}
                        value={[sprint.name]}
                        onChange={values => setSelection(values[0])}
                    />
                )}
            </header>
            {sprint ? (
                <>
                    <SprintSummary sprint={sprint} />
                    <TeamProgress teams={sprint.teams} upcoming={sprint.status === "Upcoming"} />
                    <SharedTickets key={sprint.name} tickets={sprint.tickets} teams={sprint.teams} />
                </>
            ) : (
                <section className={styles.empty}>
                    <h2>No sprints yet</h2>
                    <p className="page-description">Team progress will appear here once a sprint is created.</p>
                    {permissions.canCreateSprints && (
                        <Button onClick={() => navigate("/sprints")}>Create sprint</Button>
                    )}
                </section>
            )}
        </div>
    );
}
