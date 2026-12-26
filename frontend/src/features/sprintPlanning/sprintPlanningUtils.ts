import type { PlannedTicket, SprintDraft } from "./sprintPlanningTypes";
import type { ApiSprint } from "./sprintPlanningTypes";

export function formatSprintDate(date: string) {
    return new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    }).format(new Date(`${date}T00:00:00`));
}

/** Every team, not only the ones of a sprint: a ticket can have others. */
export function getTeamName(teamId: number, allTeams: { id: number; name: string }[]) {
    return allTeams.find((team) => team.id === teamId)?.name ?? `Team ${teamId}`;
}

export function toApiSprint(sprint: SprintDraft): ApiSprint {
    return {
        id: sprint.id,
        name: sprint.name,
        start_date: sprint.startDate,
        end_date: sprint.endDate,
        goal: sprint.goal,
        status: sprint.status,
    };
}

export function toSprintDraft(sprint: ApiSprint): SprintDraft {
    return {
        id: sprint.id,
        name: sprint.name,
        startDate: sprint.start_date,
        endDate: sprint.end_date,
        goal: sprint.goal,
        status: sprint.status,
    };
}

export function toDateInputValue(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

export function getTodayDateInputValue(): string {
    return toDateInputValue(new Date());
}

export function isCurrentOrFutureSprint(sprint: Pick<SprintDraft, "endDate">): boolean {
    return sprint.endDate >= getTodayDateInputValue();
}

export function addCalendarDays(date: string, days: number): string {
    const result = new Date(`${date}T00:00:00`);
    result.setDate(result.getDate() + days);
    return toDateInputValue(result);
}

export function getSprintDurationDays(sprint: SprintDraft): number {
    const start = new Date(`${sprint.startDate}T00:00:00`);
    const end = new Date(`${sprint.endDate}T00:00:00`);
    return Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

export function plannedPoints(tickets: PlannedTicket[], teamId: number) {
    return tickets
        .filter((planned) => planned.teamIds.includes(teamId))
        .reduce((total, planned) => total + (planned.ticket.estimate_points ?? 0), 0);
}
