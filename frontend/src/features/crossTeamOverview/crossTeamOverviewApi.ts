import { getSprintPlanningBacklog } from "../sprintPlanning/sprintPlanningApi";
import type { ApiSprint } from "../sprintPlanning/sprintPlanningTypes";
import { formatSprintDate } from "../sprintPlanning/sprintPlanningUtils";
import { getTeamCapacities, getTeams } from "../teams/teamsApi";
import type { BacklogTicket } from "../productBacklog/productBacklogTypes";
import type { OverviewTicket, SprintOverview } from "./crossTeamOverviewTypes";

interface SprintTicket extends BacklogTicket {
    from_history?: boolean;
    moved_to_sprint?: number | null;
}

function getDuration(sprint: ApiSprint) {
    const days = (Date.parse(sprint.end_date) - Date.parse(sprint.start_date)) / 86400000 + 1;
    if (days % 7 === 0) return days === 7 ? "1 week" : `${days / 7} weeks`;
    return days === 1 ? "1 day" : `${days} days`;
}

function getOutcome(ticket: SprintTicket, sprints: ApiSprint[]) {
    if (!ticket.from_history) return undefined;
    if (ticket.moved_to_sprint == null) return "Back to backlog";
    const destination = sprints.find(item => item.id === ticket.moved_to_sprint);
    return `Moved to ${destination?.name ?? `Sprint #${ticket.moved_to_sprint}`}`;
}

export async function getCrossTeamOverview(
    sprint: ApiSprint,
    sprints: ApiSprint[]
): Promise<SprintOverview> {
    const upcoming = sprint.status === "Planning";
    const [tickets, sprintTeams, capacities] = await Promise.all([
        getSprintPlanningBacklog({ sprint: sprint.id }),
        getTeams({ sprint: sprint.id }),
        upcoming ? getTeamCapacities(sprint.id) : Promise.resolve([]),
    ]);

    const teams = sprintTeams.map(({ id, name }) => ({
        id, name, planned: 0, done: 0,
        capacity: capacities.find(item => item.team === id)?.capacity_points ?? 0,
    }));
    const byId = new Map(teams.map(team => [team.id, team]));
    const overviewTickets: OverviewTicket[] = [];
    let done = 0;
    let inProgress = 0;
    let unassigned = 0;
    let unassignedCount = 0;

    // Count each ticket once for the sprint and once on each participating board.
    for (const ticket of tickets) {
        const points = ticket.estimate_points ?? 0;
        if (ticket.status === "DONE") done += points;
        else if (!ticket.teams.length) {
            unassigned += points;
            unassignedCount++;
        }
        else if (ticket.status !== "TODO") inProgress += points;

        for (const id of ticket.teams) {
            const team = byId.get(id);
            if (!team) continue;
            team.planned += points;
            if (ticket.status === "DONE") team.done += points;
        }
        if (sprint.status === "Finished" || ticket.teams.length > 1) {
            overviewTickets.push({ ...ticket, outcome: getOutcome(ticket, sprints) });
        }
    }

    return {
        id: sprint.id,
        name: sprint.name,
        dates: `${formatSprintDate(sprint.start_date)} – ${formatSprintDate(sprint.end_date)}`,
        duration: getDuration(sprint),
        status: upcoming ? "Upcoming" : sprint.status === "Active" ? "Active" : "Finished",
        done, inProgress, unassigned, unassignedCount, teams, tickets: overviewTickets,
    };
}
