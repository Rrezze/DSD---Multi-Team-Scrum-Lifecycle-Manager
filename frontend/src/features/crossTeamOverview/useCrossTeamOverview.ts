import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import useDelayedFlag from "../../hooks/useDelayedFlag";
import { getSprints } from "../sprintPlanning/sprintPlanningApi";
import type { ApiSprint } from "../sprintPlanning/sprintPlanningTypes";
import { getCrossTeamOverview } from "./crossTeamOverviewApi";
import type { SprintOverview } from "./crossTeamOverviewTypes";

export default function useCrossTeamOverview() {
    const [params, setParams] = useSearchParams();
    const [sprints, setSprints] = useState<ApiSprint[] | null>(null);
    const [overview, setOverview] = useState<SprintOverview | null>(null);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);

    const sprint = sprints?.find(item => item.id === Number(params.get("sprint")))
        ?? sprints?.find(item => item.status === "Active")
        ?? sprints?.find(item => item.status === "Planning")
        ?? sprints?.at(-1);

    useEffect(() => {
        let cancelled = false;
        getSprints().then(items => {
            if (!cancelled) {
                setSprints([...items].sort((a, b) => a.start_date.localeCompare(b.start_date)));
            }
        }).catch(reason => {
            if (!cancelled) setError(reason instanceof Error ? reason.message : "Failed to load sprints.");
        });
        return () => { cancelled = true; };
    }, [attempt]);

    useEffect(() => {
        if (!sprint || !sprints) return;
        let cancelled = false;
        setError("");
        // Keep the last successfully loaded overview visible until the next is ready.
        getCrossTeamOverview(sprint, sprints).then(data => {
            if (!cancelled) setOverview(data);
        }).catch(reason => {
            if (!cancelled) setError(reason instanceof Error ? reason.message : "Failed to load overview.");
        });
        return () => { cancelled = true; };
    }, [sprint, sprints]);

    const retry = () => {
        setError("");
        setSprints(null);
        setOverview(null);
        setAttempt(value => value + 1);
    };

    const isUpdating = overview !== null && overview.id !== sprint?.id;
    const showLoading = useDelayedFlag(!error && !overview && sprints?.length !== 0);
    const showUpdating = useDelayedFlag(!error && isUpdating);

    return {
        sprints, sprint, overview, error, retry, showLoading, isUpdating, showUpdating,
        selectSprint: (id: string) => setParams({ sprint: id }, { replace: true }),
    };
}
