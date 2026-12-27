import { getMemberships } from "../../features/teams/teamsApi";
import { getUsers } from "../../features/users/usersApi";
import { getUserName } from "../../features/users/usersTypes";

/**
 * Names of the assignees the backend will remove when a ticket gets these
 * teams in this sprint: the ones who aren't in any of the teams. In the product
 * backlog (sprint null) nobody is removed.
 */
export async function getRemovedAssigneeNames(
    assigneeIds: number[],
    teamIds: number[],
    sprintId: number | null
): Promise<string[]> {
    if (sprintId === null || assigneeIds.length === 0) return [];

    const memberships = await getMemberships(undefined, sprintId);
    const eligibleIds = new Set(
        memberships
            .filter((item) => teamIds.includes(item.team) && item.user_is_active !== false)
            .map((item) => item.user)
    );
    const removedIds = assigneeIds.filter((id) => !eligibleIds.has(id));
    if (removedIds.length === 0) return [];

    const users = await getUsers();
    return removedIds.map((id) => {
        const user = users.find((item) => item.id === id);
        return user ? getUserName(user) : `User #${id}`;
    });
}
