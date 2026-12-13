import { isUserRole } from "./authenticationTypes";
import type { LoginUser, SessionUser } from "./authenticationTypes";

import { getRolePermissions } from "./rolePermissions";

const SESSION_KEY = "scrumflow.user";

export function readSessionUser(): SessionUser | null {
    try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const user = JSON.parse(raw);
        if (!user || !Number.isSafeInteger(user.id) || user.id <= 0
            || typeof user.username !== "string" || !user.username.trim()
            || typeof user.name !== "string" || !user.name.trim() || !isUserRole(user.role)) {
            return null;
        }
        const permissions = getRolePermissions(user.role);
        const session = { username: user.username, name: user.name, role: user.role, permissions, id: user.id };
        if (user.permissions?.canViewUsers !== permissions.canViewUsers
            || user.permissions?.canCreateUsers !== permissions.canCreateUsers
            || user.permissions?.canManageUsers !== permissions.canManageUsers
            || user.permissions?.canCreateTickets !== permissions.canCreateTickets
            || user.permissions?.canReorderTickets !== permissions.canReorderTickets
            || user.permissions?.canDeleteTickets !== permissions.canDeleteTickets
            || user.permissions?.canManageTeams !== permissions.canManageTeams
            || user.permissions?.canCreateSprints !== permissions.canCreateSprints
            || user.permissions?.canPlanSprints !== permissions.canPlanSprints
            || user.permissions?.canMoveTeamBoardTickets !== permissions.canMoveTeamBoardTickets) {
            sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        }
        return session;
    } catch {
        return null;
    }
}

export function saveSessionUser(user: LoginUser) {
    const session: SessionUser = {
        username: user.username,
        name: [user.first_name, user.last_name].join(" ").trim() || user.username,
        role: user.role,
        permissions: getRolePermissions(user.role),
        id: user.id,
    };
    try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        return session;
    } catch {
        throw new Error("Unable to save your session. Allow browser storage and try again.");
    }
}

export function clearSessionUser() {
    sessionStorage.removeItem(SESSION_KEY);
}
