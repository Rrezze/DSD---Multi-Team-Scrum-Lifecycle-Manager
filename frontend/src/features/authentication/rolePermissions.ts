import type { LoginUser } from "./authenticationTypes";

export interface RolePermissions {
    canCreateUsers: boolean;
    canCreateTickets: boolean;
    canReorderTickets: boolean;
}

export function getRolePermissions(role: LoginUser["role"]): RolePermissions {
    return {
        canCreateUsers: role === "ENGINEERING_MANAGER",
        canCreateTickets: true,
        canReorderTickets: role === "PRODUCT_OWNER",
    };
}
