import { getBacklogTickets } from "../productBacklog/productBacklogApi";
import { getTeamCapacities, getTeams } from "../teams/teamsApi";
import type { BacklogTicket } from "../productBacklog/productBacklogTypes";
import apiClient from "../../services/apiClient";
import API_ENDPOINTS from "../../constants/apiEndPoints";
import type { ApiErrorResponse } from "../../types/apiTypes";
import { getApiErrorMessage } from "../../utils/apiErrorHandler";
import type { ApiSprint, PlannedTicket, PlanningTeam, SprintPayload, SprintStatus } from "./sprintPlanningTypes";
const SPRINT_STATUSES: SprintStatus[] = ["Planning", "Active", "Finished"];

export interface SprintPlanningData {
    tickets: BacklogTicket[];
    plannedTickets: BacklogTicket[];
    teams: PlanningTeam[];
}
export interface SprintPlanningBacklogFilters {
    search?: string;
    type?: string[];
    status?: string[];
    priorityLevel?: string[];
    estimate?: string[];
    sprint?: number | "none";
    team?: string[];
    done?: boolean;
}
async function readResponseData(response: Response): Promise<unknown> {
    const responseText = await response.text();

    try {
        return responseText ? JSON.parse(responseText) as unknown : null;
    } catch {
        if (response.ok) {
            throw new Error("Invalid response received from the server.");
        }
        return null;
    }
}

function throwForError(data: unknown, response: Response): void {
    if (!response.ok) {
        const errorData = data && typeof data === "object"
            ? data as ApiErrorResponse
            : {};
        throw new Error(getApiErrorMessage(errorData, response.status));
    }
}

function isApiSprint(value: unknown): value is ApiSprint {
    if (!value || typeof value !== "object") return false;
    const sprint = value as Record<string, unknown>;
    return typeof sprint.id === "number"
        && typeof sprint.name === "string"
        && typeof sprint.start_date === "string"
        && typeof sprint.end_date === "string"
        && typeof sprint.goal === "string"
        && SPRINT_STATUSES.includes(sprint.status as SprintStatus);
}

export async function getSprints(): Promise<ApiSprint[]> {
    const response = await apiClient.request(API_ENDPOINTS.SPRINTS, { method: "GET" });
    const data = await readResponseData(response);
    throwForError(data, response);
    if (!Array.isArray(data) || !data.every(isApiSprint)) {
        throw new Error("Invalid sprints response.");
    }
    return data;
}

export async function createSprint(payload: SprintPayload): Promise<ApiSprint> {
    const response = await apiClient.request(API_ENDPOINTS.SPRINTS, {
        method: "POST",
        body: JSON.stringify(payload),
    });
    const data = await readResponseData(response);
    throwForError(data, response);
    if (!isApiSprint(data)) throw new Error("Invalid created sprint response.");
    return data;
}

export async function updateSprint(
    sprintId: number,
    payload: SprintPayload
): Promise<ApiSprint> {
    const response = await apiClient.request(API_ENDPOINTS.SPRINT_DETAIL(sprintId), {
        method: "PATCH",
        body: JSON.stringify(payload),
    });
    const data = await readResponseData(response);
    throwForError(data, response);
    if (!isApiSprint(data)) throw new Error("Invalid updated sprint response.");
    return data;
}

export async function deleteSprint(sprintId: number): Promise<void> {
    const response = await apiClient.request(
        API_ENDPOINTS.SPRINT_DETAIL(sprintId),
        { method: "DELETE" }
    );
    if (!response.ok) {
        const data = await readResponseData(response);
        throwForError(data, response);
    }
}


export async function getSprintPlanningBacklog(
    filters: SprintPlanningBacklogFilters = {}
): Promise<BacklogTicket[]> {
    // Build the filters supported directly by the backend.
    const baseParams = new URLSearchParams();

    if (filters.search?.trim()) {
        baseParams.set("search", filters.search.trim());
    }
    if (filters.type?.length) {
        baseParams.set("type", filters.type.join(","));
    }
    if (filters.status?.length) {
        baseParams.set("status", filters.status.join(","));
    }
    if (filters.priorityLevel?.length) {
        baseParams.set("priority_level", filters.priorityLevel.join(","));
    }
    if (filters.team?.length) {
        baseParams.set("team", filters.team.join(","));
    }
    if (filters.sprint !== undefined) {
        baseParams.set("sprint", String(filters.sprint));
    }
    if (filters.done !== undefined) {
        baseParams.set("done", String(filters.done));
    }

    const selectedEstimates = filters.estimate ?? [];
    const includeUnestimated = selectedEstimates.includes("not-estimated");

    // Convert selected numeric estimates into valid whole numbers.
    const estimateValues = selectedEstimates
        .filter((value) => value !== "not-estimated")
        .map(Number);

    if (estimateValues.some((value) =>
        !Number.isInteger(value) || value < 0
    )) {
        throw new Error("Invalid estimate filter.");
    }

    // Without an estimate selection, fetch the backlog once.
    // With "Not estimated", fetch the matching backlog and select null estimates.
    const requests: Array<number | null> = estimateValues.length
        ? [...estimateValues]
        : [null];

    if (includeUnestimated && estimateValues.length) {
        requests.push(null);
    }

    const ticketResults = await Promise.all(
        requests.map(async (estimate) => {
            const params = new URLSearchParams(baseParams);

            if (estimate !== null) {
                params.set("points_min", String(estimate));
                params.set("points_max", String(estimate));
            }

            const query = params.toString();
            const endpoint = query
                ? `${API_ENDPOINTS.TICKETS}?${query}`
                : API_ENDPOINTS.TICKETS;

            const response = await apiClient.request(endpoint, {
                method: "GET",
            });

            const data = await readResponseData(response);
            throwForError(data, response);

            if (!Array.isArray(data)) {
                throw new Error("Invalid backlog tickets response.");
            }

            // The backend has no null-estimate filter, so select those
            // tickets from the server response on the frontend.
            return estimate === null && includeUnestimated
                ? data.filter((ticket) =>
                    (ticket as BacklogTicket).estimate_points === null
                ) as BacklogTicket[]
                : data as BacklogTicket[];
        })
    );

    // Merge results without displaying duplicate tickets.
    return Array.from(
        new Map(
            ticketResults.flat().map((ticket) => [ticket.id, ticket])
        ).values()
    );
}


/**
 * Fetches the latest server-side details of an individual ticket.
 * Used when opening View Ticket or Edit Ticket.
 */
export async function getSprintPlanningTicket(
    ticketId: number
): Promise<BacklogTicket> {
    const response = await apiClient.request(
        API_ENDPOINTS.TICKET_DETAIL(ticketId),
        { method: "GET" }
    );

    const data = await readResponseData(response);
    throwForError(data, response);

    if (
        !data
        || typeof data !== "object"
        || typeof (data as BacklogTicket).id !== "number"
    ) {
        throw new Error("Invalid ticket details response.");
    }

    return data as BacklogTicket;
}
export async function getSprintPlanningData(sprintId: number): Promise<SprintPlanningData> {
    const [allTickets, apiTeams, capacities] = await Promise.all([
        getBacklogTickets(),
        getTeams({ sprint: sprintId }),
        getTeamCapacities(sprintId),
    ]);
    const capacityByTeamId = new Map(
        capacities.map((capacity) => [capacity.team, capacity.capacity_points])
    );

    const teams: PlanningTeam[] = apiTeams.map((team) => ({
        id: team.id,
        name: team.name,
        description: team.description,
        is_active: team.is_active,
        capacity_points: capacityByTeamId.get(team.id) ?? null,
    }));

    return {
        tickets: allTickets.filter((ticket) => ticket.sprint === null),
        plannedTickets: allTickets.filter((ticket) => ticket.sprint === sprintId),
        teams,
    };
}

export async function getSprintOverviewData(
    activeSprintId: number | null,
    sprintIds: number[]
) {
    const [allTickets, apiTeams, capacitiesBySprint] = await Promise.all([
        getBacklogTickets(),
        activeSprintId !== null ? getTeams({ sprint: activeSprintId }) : Promise.resolve([]),
        Promise.all(sprintIds.map(async (sprintId) => [
            sprintId,
            await getTeamCapacities(sprintId),
        ] as const)),
    ]);

    const teams: PlanningTeam[] = apiTeams.map((team) => ({
        id: team.id,
        name: team.name,
        description: team.description,
        is_active: team.is_active,
        capacity_points: null,
    }));

    const backlogTickets = allTickets.filter(
        (t) => t.sprint === null && t.status !== "DONE"
    );

    const plannedBySprint: Record<number, PlannedTicket[]> = {};
    for (const ticket of allTickets) {
        if (ticket.sprint === null) continue;
        (plannedBySprint[ticket.sprint] ??= []).push({
            ticket,
            teamIds: ticket.teams,
        });
    }

    const capacityBySprint = Object.fromEntries(
        capacitiesBySprint.map(([sprintId, capacities]) => [
            sprintId,
            capacities.reduce(
                (total, capacity) => total + (capacity.capacity_points ?? 0),
                0
            ),
        ])
    ) as Record<number, number>;

    return { backlogTickets, plannedBySprint, teams, capacityBySprint };
}
