import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { http, HttpResponse } from "msw";
import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import { routes } from "../../../router";
import { saveSessionUser } from "../authenticationSession";
import { loginUser } from "./authentication.fixtures";

function openRoute(path: string) {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    return render(<RouterProvider router={router} />);
}

describe("Login session routing", () => {
    beforeEach(() => {
        sessionStorage.clear();
        server.use(
            http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json([])),
            http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json([]))
        );
    });

    it("shows the shared sidebar after login and across navigation without a workspace header", async () => {
        openRoute("/teams");
        const username = await screen.findByRole("textbox", { name: "Username" });
        // the login screen has no sidebar
        expect(screen.queryByRole("complementary")).toBeNull();
        expect(screen.queryByRole("banner", { name: "Workspace" })).toBeNull();
        expect(screen.queryByRole("navigation")).toBeNull();
        expect(screen.queryByText("WORKSPACE")).toBeNull();
        expect(screen.queryByRole("button", { name: "Log out" })).toBeNull();
        fireEvent.change(username, { target: { value: loginUser.username } });
        fireEvent.click(screen.getByRole("button", { name: "Log in" }));
        await screen.findByRole("heading", { name: "Cross-Team Overview" });
        const sidebar = screen.getByRole("complementary");
        fireEvent.click(screen.getByRole("link", { name: "Teams" }));
        expect(screen.queryByRole("banner", { name: "Workspace" })).toBeNull();
        expect(screen.queryByText("WORKSPACE")).toBeNull();
        expect(screen.getByRole("complementary")).toBe(sidebar);
        expect(sidebar).toContainElement(screen.getByRole("button", { name: "Log out" }));
        expect(within(sidebar).getByText("Ana Dev", { exact: true })).toBeVisible();
        fireEvent.click(screen.getByRole("button", { name: "Log out" }));
        expect(await screen.findByRole("textbox", { name: "Username" })).toBeVisible();
    });

    it.each(["ADMIN", "PRODUCT_OWNER", "DEVELOPER", "ENGINEERING_MANAGER"] as const)(
        "opens Cross-Team Overview after login for %s and keeps the sidebar order",
        async (role) => {
            server.use(http.post(API_ENDPOINTS.LOGIN, () => HttpResponse.json({ ...loginUser, role })));
            openRoute("/");
            const username = await screen.findByRole("textbox", { name: "Username" });
            fireEvent.change(username, { target: { value: loginUser.username } });
            fireEvent.click(screen.getByRole("button", { name: "Log in" }));
            const heading = await screen.findByRole("heading", { name: "Cross-Team Overview" });
            await waitFor(() => expect(heading).toHaveFocus());
            const links = within(screen.getByRole("navigation")).getAllByRole("link");
            expect(links.map(link => link.getAttribute("aria-label"))).toEqual([
                "Cross-Team Overview", "Product Backlog", "Sprint Planning", "Team Boards", "Teams",
                ...(role === "DEVELOPER" ? [] : ["Users"]),
            ]);
            expect(links[0]).toHaveAttribute("aria-current", "page");
            fireEvent.click(links[1]);
            expect(await screen.findByRole("heading", { name: "Product Backlog" })).toBeVisible();
        }
    );

    it.each(["ADMIN", "PRODUCT_OWNER", "DEVELOPER", "ENGINEERING_MANAGER"] as const)(
        "opens Cross-Team Overview at the root for a restored %s session",
        async (role) => {
            saveSessionUser({ ...loginUser, role });
            openRoute("/");
            expect(await screen.findByRole("heading", { name: "Cross-Team Overview" })).toBeVisible();
            expect(screen.getByRole("link", { name: "Cross-Team Overview" })).toHaveAttribute("aria-current", "page");
        }
    );

    it("protects the Cross-Team Overview from unauthenticated users", async () => {
        openRoute("/overview");
        expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeVisible();
    });

    it.each([
        null,
        "invalid JSON",
        '{"username":"ana","name":"Ana","role":"UNKNOWN"}',
        '{"username":"ana","name":"Ana","role":"DEVELOPER"}',
    ])(
        "redirects a direct backlog visit with an absent or invalid session (%s)", async (raw) => {
            if (raw) sessionStorage.setItem("scrumflow.user", raw);
            openRoute("/productbacklog");
            expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeVisible();
            expect(screen.queryByRole("heading", { name: "Product Backlog" })).toBeNull();
        }
    );

    it.each([
        ["ADMIN", false],
        ["PRODUCT_OWNER", true],
        ["ENGINEERING_MANAGER", false],
        ["DEVELOPER", false],
    ] as const)("restores %s controls from a previous session", async (role, reorder) => {
        sessionStorage.setItem("scrumflow.user", JSON.stringify({
            id: 1,
            username: "ana",
            name: "Ana",
            role,
        }));
        const page = openRoute("/productbacklog");
        await screen.findByText("Implement login");
        const createTicketButton = screen.getByRole("button", { name: "+ Create Ticket" });
        expect(createTicketButton).toBeVisible();
        expect(Boolean(screen.queryByRole("link", { name: "Users" }))).toBe(role !== "DEVELOPER");
        expect(Boolean(screen.queryAllByRole("button", { name: /Drag ticket/ }).length)).toBe(reorder);
        fireEvent.click(createTicketButton);
        expect(await screen.findByRole("dialog")).toBeVisible();
        const session = JSON.parse(sessionStorage.getItem("scrumflow.user")!);
        expect(session.permissions).toEqual({
            canViewUsers: role !== "DEVELOPER",
            canCreateUsers: role === "ENGINEERING_MANAGER",
            canManageUsers: role === "ENGINEERING_MANAGER",
            canCreateTickets: true,
            canReorderTickets: reorder,
            canDeleteTickets: true,
            canManageTeams: role === "ENGINEERING_MANAGER",
            canCreateSprints: role === "PRODUCT_OWNER",
            canPlanSprints: true,
            canMoveTeamBoardTickets: role === "DEVELOPER",
        });
        page.unmount();
        openRoute("/productbacklog");
        await screen.findByText("Implement login");
        expect(screen.getByRole("button", { name: "+ Create Ticket" })).toBeVisible();
        expect(Boolean(screen.queryAllByRole("button", { name: /Drag ticket/ }).length)).toBe(reorder);
    });

    it("sends a developer who opens /users directly back to Cross-Team Overview", async () => {
        saveSessionUser(loginUser);
        openRoute("/users");
        expect(await screen.findByRole("heading", { name: "Cross-Team Overview" })).toBeVisible();
        expect(screen.queryByRole("heading", { name: "Users" })).toBeNull();
    });

    it("restores the user, logs out, and blocks a later backlog visit", async () => {
        saveSessionUser(loginUser);
        const page = openRoute("/login");
        const sidebar = screen.getByRole("complementary");
        expect(await within(sidebar).findByText("Ana Dev", { exact: true })).toBeVisible();
        expect(screen.queryByRole("banner", { name: "Workspace" })).toBeNull();
        expect(screen.getByRole("heading", { name: "Cross-Team Overview" })).toBeVisible();
        fireEvent.click(screen.getByRole("button", { name: "Log out" }));
        expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeVisible();
        expect(sessionStorage.getItem("scrumflow.user")).toBeNull();
        expect(screen.queryByRole("navigation")).toBeNull();
        page.unmount();
        openRoute("/productbacklog");
        expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeVisible();
    });
});
