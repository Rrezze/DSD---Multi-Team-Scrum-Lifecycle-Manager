
import { createBrowserRouter, Navigate, useLocation } from "react-router-dom";

import PageNotFound from "./components/pageNotFound/pagenotFound";
import { AuthProvider } from "./features/authentication/authContext";
import { LoginRoute, LogoutRoute, ProtectedRoute, RequirePermission } from "./features/authentication/sessionRoutes";

import CrossTeamOverview from "./features/crossTeamOverview/crossTeamOverview";
import ProductBacklog from "./features/productBacklog/productBacklog";
import SprintPlanning from "./features/sprintPlanning/sprintPlanning";
import Teams from "./features/teams/teams";
import Users from "./features/users/users";
import TeamBoards from "./features/teamBoards/teamBoards";
import Settings from "./features/settings/settings";

import { MainLayout } from "./layouts/mainLayout/mainLayout";

function routeId(params: URLSearchParams, name: string) {
    const id = Number(params.get(name));
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function SprintPlanningPage() {
    const { search } = useLocation();
    const params = new URLSearchParams(search);
    return (
        <SprintPlanning
            key={search}
            initialSprintId={routeId(params, "sprint")}
            initialViewMode={params.get("view") === "overview" ? "overview" : undefined}
        />
    );
}

function TeamBoardsPage() {
    const { search } = useLocation();
    const params = new URLSearchParams(search);
    return (
        <TeamBoards
            key={search}
            initialSprintId={routeId(params, "sprint")}
            initialTeamId={routeId(params, "team")}
        />
    );
}

// Application routes with authentication and protected pages.
export const routes = [
    {
        path: "/",
        element: (
            <AuthProvider>
                <MainLayout />
            </AuthProvider>
        ),
        children: [
            // Login page is accessible without authentication.
            {
                path: "login",
                element: <LoginRoute />,
            },
            {
                path: "logout",
                element: <LogoutRoute />,
            },
            {
                element: <ProtectedRoute />,
                children: [
                    {
                        index: true,
                        element: <Navigate to="/overview" replace />,
                    },
                    {
                        path: "productbacklog",
                        element: <ProductBacklog />,
                    },
                    {
                        path: "users",
                        element: (
                            <RequirePermission permission="canViewUsers">
                                <Users />
                            </RequirePermission>
                        ),
                    },
                    {
                        path: "sprints",
                        element: <SprintPlanningPage />,
                    },
                    {
                        path: "teams",
                        element: <Teams />,
                    },
                    {
                        path: "boards",
                        element: <TeamBoardsPage />,
                    },
                    {
                        path: "overview",
                        element: <CrossTeamOverview />,
                    },
                    {
                        path: "settings",
                        element: <Settings />,
                    },
                    {
                        path: "*",
                        element: <PageNotFound />,
                    },
                ],
            },
        ],
    },
];

export const router = createBrowserRouter(routes);
