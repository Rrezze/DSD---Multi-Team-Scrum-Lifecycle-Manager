import { getMemberships } from "../../features/teams/teamsApi";

/**
 * Names of the assignees the backend will remove when a ticket gets these
 * teams in this sprint: the ones who aren't in any of the teams. In the product
 * backlog (sprint null) nobody is removed.
 */
export async function getRemovedAssigneeNames(
    ticket: { assignees?: number[]; assignee_names?: string[] },
    teamIds: number[],
    sprintId: number | null
): Promise<string[]> {
    // The API sends the names in the same order as the IDs
    const { assignees: assigneeIds = [], assignee_names: names = [] } = ticket;
    if (sprintId === null || assigneeIds.length === 0) return [];

    const memberships = await getMemberships(undefined, sprintId);
    const eligibleIds = new Set(
        memberships
            .filter((item) => teamIds.includes(item.team) && item.user_is_active !== false)
            .map((item) => item.user)
    );
    return assigneeIds
        .map((id, index) => ({ id, name: names[index] ?? `User #${id}` }))
        .filter(({ id }) => !eligibleIds.has(id))
        .map(({ name }) => name);
}
