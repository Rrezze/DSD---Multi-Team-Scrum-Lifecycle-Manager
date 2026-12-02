import type { LoginUser } from "./authenticationTypes";

export interface RolePermissions {
    canCreateUsers: boolean;
    canCreateTickets: boolean;
    canReorderTickets: boolean;
    canManageTeams: boolean;
    canCreateSprints: boolean;
    canPlanSprints: boolean;
    canMoveTeamBoardTickets: boolean;
}

export function getRolePermissions(role: LoginUser["role"]): RolePermissions {
    return {
        canCreateUsers: role === "ENGINEERING_MANAGER",
        canCreateTickets: true,
        canReorderTickets: role === "PRODUCT_OWNER",
        canManageTeams: role === "ENGINEERING_MANAGER",
        canCreateSprints: role === "PRODUCT_OWNER",
        canPlanSprints: role !== "ENGINEERING_MANAGER",
        canMoveTeamBoardTickets: role === "DEVELOPER",
    };
}
