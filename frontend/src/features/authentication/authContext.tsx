import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";
import { clearSessionUser, readSessionUser, saveSessionUser } from "./authenticationSession";
import type { LoginUser, SessionUser } from "./authenticationTypes";
import { getRolePermissions } from "./rolePermissions";
import type { RolePermissions } from "./rolePermissions";

interface AuthState {
    user: SessionUser | null;
    permissions: RolePermissions;
    signIn: (user: LoginUser) => void;
    signOut: () => void;
}

const AuthContext = createContext<AuthState | null>(null);
const guestPermissions: RolePermissions = {
    canViewUsers: false,
    canCreateUsers: false,
    canManageUsers: false,
    canCreateTickets: false,
    canReorderTickets: false,
    canDeleteTickets: false,
    canManageTeams: false,
    canCreateSprints: false,
    canPlanSprints: false,
    canMoveTeamBoardTickets: false,
};

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState(readSessionUser);
    const permissions = user ? getRolePermissions(user.role) : guestPermissions;

    function signIn(identity: LoginUser) {
        setUser(saveSessionUser(identity));
    }

    function signOut() {
        clearSessionUser();
        setUser(null);
    }

    return (
        <AuthContext.Provider value={{ user, permissions, signIn, signOut }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const auth = useContext(AuthContext);
    if (!auth) throw new Error("useAuth requires an AuthProvider.");
    return auth;
}
