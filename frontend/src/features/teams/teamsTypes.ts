
/**
 * Teams feature - Type Definitions
 *
 * Contains types specific to team management.
 */

import type { User } from "../../types/userTypes";

/**
 * Represents a member assigned to a team.
 */
export interface TeamMember {
    user: User;
    // From the membership in the selected sprint (not set for a member
    // shown before saving, e.g. while dragging).
    membershipId?: number;
    role?: "DEVELOPER" | "SCRUM_MASTER";
}

/**
 * Represents a team in the selected sprint.
 */
export interface Team {
    id: number;
    name: string;
    description: string;

    // Number of members displayed in the Teams list.
    memberCount: number;

    // Actual member details available for this team.
    members: TeamMember[];

    // Team capacity shown in the UI: the refined one if the EM set it,
    // otherwise the calculated one.
    capacityPoints?: number;

    // Capacity calculated from the members' availability.
    calculatedCapacityPoints?: number;

    // Capacity set by the EM for this sprint, or null if not refined.
    refinedCapacityPoints?: number | null;
}

/**
 * Represents the Team data returned by the backend API.
 */
export interface ApiTeam {
    id: number;
    name: string;
    description: string;
    is_active: boolean;
}

/**
 * Response of adding an existing team to a sprint.
 *
 * members_added is the number of people added to the selected sprint.
 */
export interface AddTeamToSprintResponse {
    team: ApiTeam;
    members_added: number;
}

/**
 * Data required to create a team.
 */
export interface CreateTeamPayload {
    name: string;
    description?: string;
    // Only when creating: the sprint the team is added to, and whether
    // it's also added to the sprints after it.
    sprint?: number;
    apply_to?: "sprint" | "following";
}