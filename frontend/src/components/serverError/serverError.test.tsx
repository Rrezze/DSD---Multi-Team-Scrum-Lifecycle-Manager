import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AuthProvider } from "../../features/authentication/authContext";
import { clearSessionUser, saveSessionUser } from "../../features/authentication/authenticationSession";
import { loginUser } from "../../features/authentication/tests/authentication.fixtures";
import CrossTeamOverview from "../../features/crossTeamOverview/crossTeamOverview";
import ProductBacklog from "../../features/productBacklog/productBacklog";
import Settings from "../../features/settings/settings";
import SprintPlanning from "../../features/sprintPlanning/sprintPlanning";
import TeamBoards from "../../features/teamBoards/teamBoards";
import Teams from "../../features/teams/teams";
import Users from "../../features/users/users";
import { server } from "../../tests/mocks/server";

const pages = [
    { title: "Cross-Team Overview", Page: CrossTeamOverview },
    { title: "Product Backlog", Page: ProductBacklog },
    { title: "Sprint Planning", Page: SprintPlanning },
    { title: "Teams", Page: Teams },
    { title: "Team Board", Page: TeamBoards },
    { title: "Users", Page: Users },
    { title: "Settings", Page: Settings },
];

describe("Pages while the server is down", () => {
    let requests: string[] = [];

    beforeEach(() => {
        requests = [];
        sessionStorage.clear();
        saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
        // What the proxy answers when the backend is down.
        server.use(
            http.get("/api/*", ({ request }) => {
                requests.push(new URL(request.url).pathname);
                return new HttpResponse("", {
                    status: 502,
                    headers: { "Content-Type": "text/plain" },
                });
            })
        );
    });

    afterEach(clearSessionUser);

    it.each(pages)("$title shows its title and one error with Retry", async ({ title, Page }) => {
        render(
            <MemoryRouter>
                <AuthProvider>
                    <Page />
                </AuthProvider>
            </MemoryRouter>
        );

        const expectOneError = async () => {
            // The error can show before the other requests of the page fail too.
            await waitFor(() => {
                expect(document.querySelector(".page-loading")).toBeNull();
                expect(screen.getByRole("alert")).toHaveTextContent(
                    "Unable to connect to the server"
                );
            });
            expect(screen.getAllByRole("alert")).toHaveLength(1);
            expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
        };

        await expectOneError();
        const firstRequests = new Set(requests);
        expect(firstRequests.size).toBeGreaterThan(0);

        requests = [];
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));

        // Everything that failed is requested again.
        await waitFor(() => expect(new Set(requests)).toEqual(firstRequests));
        await expectOneError();
    });
});
