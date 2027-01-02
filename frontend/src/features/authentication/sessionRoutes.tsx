import { useEffect } from "react";
import type { ReactNode } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "./authContext";
import type { RolePermissions } from "./rolePermissions";
import Login from "./components/login/authentication";

export function LoginRoute() {
    const { user } = useAuth();
    return user ? <Navigate to="/overview" replace state={{ fromLogin: true }} /> : <Login />;
}

// Log out is a page, so an unsaved form can ask for confirmation before it,
// like before any other page.
export function LogoutRoute() {
    const { user, signOut } = useAuth();
    useEffect(() => signOut());
    return user ? null : <Navigate to="/login" replace />;
}

export function ProtectedRoute() {
    const { user } = useAuth();
    return user ? <Outlet /> : <Navigate to="/login" replace />;
}

// Sends users without the given permission back to Cross-Team Overview,
// e.g. a developer typing /users in the address bar.
export function RequirePermission({
    permission,
    children,
}: {
    permission: keyof RolePermissions;
    children: ReactNode;
}) {
    const { permissions } = useAuth();
    return permissions[permission] ? <>{children}</> : <Navigate to="/overview" replace />;
}
