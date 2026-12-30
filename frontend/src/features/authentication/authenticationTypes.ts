import type { RolePermissions } from "./rolePermissions";

export interface LoginUser {
    id: number;
    username: string;
    first_name: string;
    last_name: string;
    role: "ADMIN" | "PRODUCT_OWNER" | "DEVELOPER" | "ENGINEERING_MANAGER";
}

export interface SessionUser {
    username: string;
    name: string;
    permissions: RolePermissions;
    role: LoginUser["role"];
    id: number;
}

export function isUserRole(value: unknown): value is LoginUser["role"] {
    return value === "ADMIN" || value === "PRODUCT_OWNER" || value === "DEVELOPER" || value === "ENGINEERING_MANAGER";
}
