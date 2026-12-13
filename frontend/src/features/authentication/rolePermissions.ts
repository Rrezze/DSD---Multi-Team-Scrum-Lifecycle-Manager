import type { LoginUser } from "./authenticationTypes";

export interface RolePermissions {
    canViewUsers: boolean;
    canCreateUsers: boolean;
    canManageUsers: boolean;
    canCreateTickets: boolean;
    canReorderTickets: boolean;
    canDeleteTickets: boolean;
    canManageTeams: boolean;
    canCreateSprints: boolean;
    canPlanSprints: boolean;
    canMoveTeamBoardTickets: boolean;
}

export function getRolePermissions(role: LoginUser["role"]): RolePermissions {
    return {
        canViewUsers: role !== "DEVELOPER",
        canCreateUsers: role === "ENGINEERING_MANAGER",
        canManageUsers: role === "ENGINEERING_MANAGER",
        canCreateTickets: true,
        canReorderTickets: role === "PRODUCT_OWNER",
        canDeleteTickets: role === "PRODUCT_OWNER",
        canManageTeams: role === "ENGINEERING_MANAGER",
        canCreateSprints: role === "PRODUCT_OWNER",
        canPlanSprints: role !== "ENGINEERING_MANAGER",
        canMoveTeamBoardTickets: role === "DEVELOPER",
    };
}
