import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it } from "vitest";
import { render, fireEvent, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LoginRoute } from "../sessionRoutes";
import { AuthProvider } from "../authContext";
import { readSessionUser } from "../authenticationSession";

function openLogin() {
    render(
        <MemoryRouter initialEntries={["/login"]}>
            <Routes>
                <Route path="/login" element={<LoginRoute />} />
                <Route path="/overview" element={<h1>Cross-Team Overview</h1>} />
            </Routes>
        </MemoryRouter>,
        { wrapper: AuthProvider }
    );
    return screen.getByRole("textbox", { name: "Username" });
}

describe("Login", () => {
    beforeEach(() => sessionStorage.clear());

    it("focuses the username and announces a blank field", () => {
        const field = openLogin();
        fireEvent.click(screen.getByRole("button", { name: "Log in" }));
        expect(field).toHaveFocus();
        expect(field).toHaveAccessibleDescription("Enter your username.");
        expect(screen.getByRole("alert")).toHaveTextContent("Enter your username.");
    });

    it("keeps unknown users on the login screen and announces the error", async () => {
        const field = openLogin();
        fireEvent.change(field, { target: { value: "unknown" } });
        fireEvent.click(screen.getByRole("button", { name: "Log in" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("User not found.");
        expect(sessionStorage.getItem("scrumflow.user")).toBeNull();
        expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
    });

    it("saves the returned identity for this tab and navigates to Cross-Team Overview", async () => {
        const field = openLogin();
        fireEvent.change(field, { target: { value: "ana" } });
        fireEvent.click(screen.getByRole("button", { name: "Log in" }));
        expect(await screen.findByRole("heading", { name: "Cross-Team Overview" })).toBeVisible();
        expect(JSON.parse(sessionStorage.getItem("scrumflow.user")!)).toEqual({
            id: 1,
            username: "ana", name: "Ana Dev", role: "DEVELOPER",
            permissions: {
                canViewUsers: false,
                canCreateUsers: false,
                canManageUsers: false,
                canCreateTickets: true,
                canReorderTickets: false,
                canDeleteTickets: true,
                canManageTeams: false,
                canCreateSprints: false,
                canPlanSprints: true,
                canMoveTeamBoardTickets: true,
            },
        });
    });

    it("recomputes team permissions from the role when restoring a saved session", () => {
        sessionStorage.setItem("scrumflow.user", JSON.stringify({
            id: 1,
            username: "owner",
            name: "Product Owner",
            role: "PRODUCT_OWNER",
            permissions: { canManageTeams: true },
        }));

        const restoredUser = readSessionUser();

        expect(restoredUser?.permissions.canManageTeams).toBe(false);
        expect(JSON.parse(sessionStorage.getItem("scrumflow.user")!)
            .permissions.canManageTeams).toBe(false);
    });
});
