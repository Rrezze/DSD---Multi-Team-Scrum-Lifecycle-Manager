import type { ApiTeamCapacity } from "../teams/teamsApi";
import type { ApiTeam } from "../teams/teamsTypes";
import type { ApiSprint } from "../sprintPlanning/sprintPlanningTypes";
import type { ApiUser } from "../users/usersTypes";
import type { ApiBoardTicket, BoardSprint, BoardTeam, BoardTicket } from "./teamBoardsTypes";

function getUserName(userId: number, users: ApiUser[]): string {
    const user = users.find((item) => item.id === userId);
    if (!user) return `User #${userId}`;
    return `${user.first_name} ${user.last_name}`.trim() || user.username;
}

export function mapApiTeamToBoardTeam(
    team: ApiTeam,
    capacities: ApiTeamCapacity[]
): BoardTeam {
    return {
        id: team.id,
        name: team.name,
        availablePoints: capacities.find((capacity) => capacity.team === team.id)
            ?.capacity_points ?? 0,
    };
}

function formatSprintDate(value: string, includeYear: boolean): string {
    const date = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) {
        throw new Error(`Invalid sprint date: ${value}`);
    }

    return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "2-digit",
        ...(includeYear ? { year: "numeric" } : {}),
        timeZone: "UTC",
    }).format(date);
}

function toLocalDateString(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

export function mapApiSprintToBoardSprint(
    sprint: ApiSprint,
    today = new Date()
): BoardSprint {
    const start = new Date(`${sprint.start_date}T00:00:00Z`);
    const end = new Date(`${sprint.end_date}T00:00:00Z`);
    const startTime = start.getTime();
    const endTime = end.getTime();
    if (Number.isNaN(startTime) || Number.isNaN(endTime) || endTime < startTime) {
        throw new Error(`Invalid sprint dates for "${sprint.name}".`);
    }

    const todayValue = toLocalDateString(today);
    const durationDays = Math.floor((endTime - startTime) / 86_400_000) + 1;

    return {
        id: sprint.id,
        name: sprint.name,
        startDate: formatSprintDate(sprint.start_date, false),
        endDate: formatSprintDate(sprint.end_date, true),
        durationDays,
        state: todayValue < sprint.start_date
            ? "PLANNING"
            : todayValue <= sprint.end_date
                ? "ACTIVE"
                : "COMPLETED",
    };
}

export function mapApiTicketToBoardTicket(
    ticket: ApiBoardTicket,
    teams: ApiTeam[],
    users: ApiUser[]
): BoardTicket {
    return {
        id: ticket.id,
        type: ticket.type,
        title: ticket.title,
        description: ticket.description,
        estimatePoints: ticket.estimate_points,
        parent: ticket.parent,
        parentTitle: null,
        parentType: null,
        assigneeIds: ticket.assignees,
        assigneeNames: ticket.assignees.map((id) => getUserName(id, users)),
        assignee: ticket.assignees.length
            ? ticket.assignees.map((id) => getUserName(id, users)).join(", ")
            : "Unassigned",
        teamIds: ticket.teams,
        teamNames: ticket.teams.map((id) =>
            teams.find((team) => team.id === id)?.name ?? `Team #${id}`
        ),
        status: ticket.status,
    };
}
