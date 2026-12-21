
/**
 * Teams API
 *
 * Handles communication with the backend Teams and Team Membership endpoints.
 *
 * Teams (stored per sprint):
 * - Fetch the teams of a sprint, and a user's team in each sprint
 * - Create, update and delete a team (only this sprint or also the following ones)
 * - Add an existing (also a deleted) team to a sprint
 * - Team capacities, developer availability and refined capacity
 *
 * Memberships:
 * - Fetch team memberships
 * - Add a developer to a team
 * - Update a membership (e.g. becoming or stepping down as Scrum Master)
 * - Remove a developer from a team
 */

import apiClient from "../../services/apiClient";
import API_ENDPOINTS from "../../constants/apiEndPoints";
import type { ApiErrorResponse } from "../../types/apiTypes";
import { getApiErrorMessage } from "../../utils/apiErrorHandler";

import type {
    AddTeamToSprintResponse,
    ApiTeam,
    CreateTeamPayload,
} from "./teamsTypes";

/**
 * Represents a team membership returned by the backend.
 *
 * A membership connects one developer to one team
 * for a particular sprint.
 */
export interface ApiMembership {
    id: number;
    user: number;
    team: number;
    sprint: number;
    role: "DEVELOPER" | "SCRUM_MASTER";
    // Read-only, so a Developer deleted after the sprint can still be shown.
    user_name?: string;
    user_email?: string;
    user_is_active?: boolean;
}

/**
 * Availability of a Developer in a sprint, in % (TEAM-8).
 */
export interface ApiMemberAvailability {
    user: number;
    availability_percent: number;
}

/**
 * Total capacity of a team in a particular sprint.
 *
 * capacity_points is the refined value if the EM set one,
 * otherwise the calculated one.
 */
export interface ApiTeamCapacity {
    team: number;
    team_name: string;
    capacity_points: number;
    // Always sent by the backend; optional so other features'
    // test fixtures don't have to list them.
    calculated_capacity_points?: number;
    refined_capacity_points?: number | null;
}
/**
 * Whether a membership change is only for the selected sprint
 * or also for the sprints after it.
 */
export type ApplyTo = "sprint" | "following";
/**
 * Data required to create a team membership.
 *
 * The backend defaults the role to DEVELOPER
 * and apply_to to sprint when they are omitted.
 */
export interface CreateMembershipPayload {
    user: number;
    team: number;
    sprint: number;
    role?: "DEVELOPER" | "SCRUM_MASTER";
    apply_to?: ApplyTo;
}

/**
 * Fields that can be updated in a team membership.
 */
export interface UpdateMembershipPayload {
    team?: number;
    role?: "DEVELOPER" | "SCRUM_MASTER";
    apply_to?: ApplyTo;
}

export interface ApiTeamShort {
    id: number;
    name: string;
}

/**
 * Reads and parses an API response.
 *
 * Handles empty responses and converts backend errors
 * into readable error messages.
 *
 * @param response - The response received from the backend.
 * @returns The parsed response data.
 * @throws Error if the request fails or the response is invalid.
 */
async function parseResponse<T>(response: Response): Promise<T> {
    const responseText = await response.text();

    let data: unknown = null;

    try {
        data = responseText ? JSON.parse(responseText) : null;
    } catch {
        if (response.ok) {
            throw new Error("Invalid response received from the server.");
        }
    }

    if (!response.ok) {
        throw new Error(
            getApiErrorMessage(data as ApiErrorResponse, response.status)
        );
    }

    return data as T;
}

/**
 * Sends a request that does not require response data.
 *
 * Useful for DELETE operations that return HTTP 204 No Content.
 *
 * @param response - The response received from the backend.
 * @throws Error if the request fails.
 */
async function handleEmptyResponse(response: Response): Promise<void> {
    if (!response.ok) {
        const responseText = await response.text();

        let data: unknown = null;

        try {
            data = responseText ? JSON.parse(responseText) : null;
        } catch {
            // Keep the original HTTP status for error handling.
        }

        throw new Error(
            getApiErrorMessage(data as ApiErrorResponse, response.status)
        );
    }
}

// ============================================================
// TEAMS
// ============================================================

/**
 * Fetches active teams by default, or all teams when includeInactive is true.
 * With sprint, only the teams that are part of that sprint (also the
 * deleted ones, for past sprints).
 *
 * @returns A list of teams.
 */
export async function getTeams(
    options: { includeInactive?: boolean; sprint?: number } = {}
): Promise<ApiTeam[]> {
    let url = `${API_ENDPOINTS.TEAMS}?active=true`;
    if (options.sprint !== undefined) {
        url = `${API_ENDPOINTS.TEAMS}?sprint=${options.sprint}`;
    } else if (options.includeInactive) {
        url = API_ENDPOINTS.TEAMS;
    }
    const response = await apiClient.request(
        url,
        {
            method: "GET",
        }
    );

    const data = await parseResponse<unknown>(response);

    if (!Array.isArray(data)) {
        throw new Error("Invalid teams response.");
    }

    return data as ApiTeam[];
}

export async function getUserSprintTeams(
    userId: number,
    sprintId: number
): Promise<ApiTeamShort[]> {
    const response = await apiClient.request(
        `${API_ENDPOINTS.USER_DETAIL(userId)}teams/?sprintId=${sprintId}`,
        { method: "GET" }
    );

    const data = await parseResponse<unknown>(response);

    if (
        !Array.isArray(data) ||
        !data.every((team) =>
            team !== null &&
            typeof team === "object" &&
            !Array.isArray(team) &&
            "id" in team &&
            typeof team.id === "number" &&
            "name" in team &&
            typeof team.name === "string"
        )
    ) {
        throw new Error("Invalid user teams response.");
    }

    return data as ApiTeamShort[];
}

/**
 * Creates a new team through the backend API.
 *
 * @param teamData - The details of the team to create.
 * @returns The newly created team.
 */
export async function createTeam(
    teamData: CreateTeamPayload
): Promise<ApiTeam> {
    const response = await apiClient.request(API_ENDPOINTS.TEAMS, {
        method: "POST",
        body: JSON.stringify(teamData),
    });

    const data = await parseResponse<unknown>(response);

    if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        !("id" in data) ||
        !("name" in data)
    ) {
        throw new Error("Invalid created team response.");
    }

    return data as ApiTeam;
}

/**
 * Adds an existing team to a sprint through the backend API.
 *
 * The team is added to this sprint only. A deleted team is made active
 * again. With withMembers, the members it had in its last sprint before
 * this one join it in this sprint too.
 *
 * @param teamId - ID of the team to add.
 * @param sprintId - The sprint to add it to.
 * @param withMembers - Whether its members are added too.
 * @returns The team and the number of people added to the sprint.
 */
export async function addTeamToSprint(
    teamId: number,
    sprintId: number,
    withMembers: boolean
): Promise<AddTeamToSprintResponse> {
    const response = await apiClient.request(
        `${API_ENDPOINTS.TEAMS}${teamId}/sprints/`,
        {
            method: "POST",
            body: JSON.stringify({
                sprint: sprintId,
                with_members: withMembers,
            }),
        }
    );

    const data = await parseResponse<unknown>(response);

    if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        !("team" in data) ||
        !("members_added" in data)
    ) {
        throw new Error("Invalid added team response.");
    }

    return data as AddTeamToSprintResponse;
}

/**
 * Updates an existing team.
 *
 * PATCH sends only the fields that have changed.
 *
 * @param teamId - ID of the team to update.
 * @param updates - Fields to update.
 * @returns The updated team.
 */
export async function updateTeam(
    teamId: number,
    updates: Partial<CreateTeamPayload>
): Promise<ApiTeam> {
    const response = await apiClient.request(
        `${API_ENDPOINTS.TEAMS}${teamId}/`,
        {
            method: "PATCH",
            body: JSON.stringify(updates),
        }
    );

    const data = await parseResponse<unknown>(response);

    if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        !("id" in data) ||
        !("name" in data)
    ) {
        throw new Error("Invalid updated team response.");
    }

    return data as ApiTeam;
}

/**
 * Removes a team from a sprint through the backend API.
 *
 * Only the given sprint changes, or also the sprints after it with
 * applyTo "following". The backend deactivates the team (is_active false)
 * once it's left in no current or future sprint; past sprints keep it.
 *
 * @param teamId - ID of the team to remove.
 * @param sprintId - The sprint to remove it from.
 * @param applyTo - Only this sprint, or also the following ones.
 */
export async function deleteTeam(
    teamId: number,
    sprintId: number,
    applyTo: ApplyTo = "sprint"
): Promise<void> {
    const response = await apiClient.request(
        `${API_ENDPOINTS.TEAMS}${teamId}/?sprint=${sprintId}&apply_to=${applyTo}`,
        {
            method: "DELETE",
        }
    );

    await handleEmptyResponse(response);
}

// ============================================================
// TEAM MEMBERSHIPS
// ============================================================

/**
 * Fetches team memberships from the backend.
 *
 * Can optionally filter by developer ID and sprint ID.
 *
 * @param userId - Optional developer ID.
 * @param sprintId - Optional sprint ID.
 * @returns A list of team memberships.
 */
export async function getMemberships(
    userId?: number,
    sprintId?: number
): Promise<ApiMembership[]> {
    const params = new URLSearchParams();

    if (userId !== undefined) {
        params.append("user", String(userId));
    }

    if (sprintId !== undefined) {
        params.append("sprint", String(sprintId));
    }

    const query = params.toString();

    const endpoint = query
        ? `/api/memberships/?${query}`
        : "/api/memberships/";

    const response = await apiClient.request(endpoint, {
        method: "GET",
    });

    const data = await parseResponse<unknown>(response);

    if (!Array.isArray(data)) {
        throw new Error("Invalid memberships response.");
    }

    return data as ApiMembership[];
}
/**
 * Fetches calculated team capacities for a sprint.
 *
 * @param sprintId - ID of the sprint.
 * @returns Total capacity information for each team.
 */
export async function getTeamCapacities(
    sprintId: number
): Promise<ApiTeamCapacity[]> {
    const response = await apiClient.request(
        `${API_ENDPOINTS.TEAMS}capacity/?sprint=${sprintId}`,
        {
            method: "GET",
        }
    );

    const data = await parseResponse<unknown>(response);

    if (!Array.isArray(data)) {
        throw new Error("Invalid team capacity response.");
    }

    return data as ApiTeamCapacity[];
}

/**
 * Fetches how much of a sprint each Developer is available, in %.
 *
 * @param sprintId - ID of the sprint.
 * @returns The availability of every Developer in the sprint.
 */
export async function getAvailability(
    sprintId: number
): Promise<ApiMemberAvailability[]> {
    const response = await apiClient.request(
        `${API_ENDPOINTS.TEAMS}availability/?sprint=${sprintId}`,
        {
            method: "GET",
        }
    );

    const data = await parseResponse<unknown>(response);

    if (!Array.isArray(data)) {
        throw new Error("Invalid availability response.");
    }

    return data as ApiMemberAvailability[];
}

/**
 * Sets the refined capacity of a team in a sprint (EM only).
 *
 * @param teamId - ID of the team.
 * @param sprintId - ID of the sprint.
 * @param refinedPoints - The new capacity, or null to go back
 * to the calculated capacity.
 * @param applyTo - Only this sprint, or also the sprints after it.
 */
export async function setRefinedCapacity(
    teamId: number,
    sprintId: number,
    refinedPoints: number | null,
    applyTo: ApplyTo = "sprint"
): Promise<void> {
    const response = await apiClient.request(
        `${API_ENDPOINTS.TEAMS}${teamId}/capacity/`,
        {
            method: "PUT",
            body: JSON.stringify({
                sprint: sprintId,
                refined_points: refinedPoints,
                apply_to: applyTo,
            }),
        }
    );

    await parseResponse<unknown>(response);
}
/**
 * Adds a developer to a team for a particular sprint.
 *
 * The sprint ID must be a valid database ID.
 *
 * @param membershipData - Developer, team and sprint details.
 * @returns The newly created membership.
 */
export async function createMembership(
    membershipData: CreateMembershipPayload
): Promise<ApiMembership> {
    const response = await apiClient.request("/api/memberships/", {
        method: "POST",
        body: JSON.stringify(membershipData),
    });

    const data = await parseResponse<unknown>(response);

    if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        !("id" in data)
    ) {
        throw new Error("Invalid created membership response.");
    }

    return data as ApiMembership;
}

/**
 * Updates an existing team membership.
 *
 * Can change the team or role.
 * The backend does not allow changing the user or sprint.
 *
 * @param membershipId - ID of the membership to update.
 * @param updates - Membership fields to update.
 * @returns The updated membership.
 */
export async function updateMembership(
    membershipId: number,
    updates: UpdateMembershipPayload
): Promise<ApiMembership> {
    const response = await apiClient.request(
        `/api/memberships/${membershipId}/`,
        {
            method: "PATCH",
            body: JSON.stringify(updates),
        }
    );

    const data = await parseResponse<unknown>(response);

    if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        !("id" in data)
    ) {
        throw new Error("Invalid updated membership response.");
    }

    return data as ApiMembership;
}

/**
 * Removes a developer from a team membership.
 *
 * @param membershipId - ID of the membership to remove.
 * @param applyTo - "following" also removes the developer from this team
 * in the sprints after it.
 */
export async function deleteMembership(
    membershipId: number,
    applyTo: ApplyTo = "sprint"
): Promise<void> {
    // DELETE has no body, so apply_to is sent in the URL.
    const query = applyTo === "following" ? "?apply_to=following" : "";
    const response = await apiClient.request(
        `/api/memberships/${membershipId}/${query}`,
        {
            method: "DELETE",
        }
    );

    await handleEmptyResponse(response);
}
// Re-export API types for consumers that import them from teamsApi.
export type {
  AddTeamToSprintResponse,
  ApiTeam,
  CreateTeamPayload,
} from "./teamsTypes";
