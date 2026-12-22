import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";

import { routes } from "../../../router";
import { AuthProvider } from "../../authentication/authContext";
import { saveSessionUser } from "../../authentication/authenticationSession";
import { loginUser } from "../../authentication/tests/authentication.fixtures";
import CrossTeamOverview from "../crossTeamOverview";

function openOverview() {
    const router = createMemoryRouter(routes, { initialEntries: ["/overview"] });
    render(<RouterProvider router={router} />);
}

function selectSprint(name: string) {
    fireEvent.click(screen.getByRole("button", { name: "Sprint" }));
    fireEvent.click(screen.getByRole("button", { name }));
}

describe("Cross-Team Overview", () => {
    beforeEach(() => {
        sessionStorage.clear();
        saveSessionUser(loginUser);
    });

    it("requires a signed-in user", async () => {
        sessionStorage.clear();
        openOverview();
        expect(await screen.findByRole("textbox", { name: "Username" })).toBeVisible();
    });

    it("opens the active sprint with workload and team progress", () => {
        openOverview();
        expect(screen.getByRole("link", { name: "Cross-Team Overview" })).toHaveAttribute("aria-current", "page");
        expect(screen.getByText("Sprint 5")).toBeVisible();
        expect(screen.getByText("44 pts")).toBeVisible();
        expect(screen.getByText("31 pts")).toBeVisible();
        expect(screen.getByRole("link", { name: /Unassigned/i })).toHaveAttribute("href", "/sprints");
        expect(screen.getByRole("link", { name: /Integration/ })).toHaveAttribute("href", "/boards");
        expect(screen.getByText("64% done · 8 pts left")).toBeVisible();
        expect(screen.getAllByRole("progressbar")).toHaveLength(5);
    });

    it("opens a read-only ticket and closes it", () => {
        openOverview();
        fireEvent.click(screen.getByText("Improve API rate limiting"));
        const dialog = within(screen.getByRole("dialog"));
        expect(dialog.getByText("Platform")).toBeVisible();
        expect(dialog.queryByText("Edit Ticket")).toBeNull();
        fireEvent.click(dialog.getByText("Cancel"));
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("shows future capacity and finished ticket outcomes", () => {
        openOverview();
        selectSprint("Sprint 6");
        expect(screen.getByText("Over capacity by 4 pts")).toBeVisible();
        expect(screen.getByText("No shared tickets in this sprint.")).toBeVisible();
        selectSprint("Sprint 4");
        expect(screen.getByText("Moved to Sprint 5")).toBeVisible();
        expect(screen.getByText("Back to backlog")).toBeVisible();
    });

    it.each(["DEVELOPER", "ENGINEERING_MANAGER", "PRODUCT_OWNER"] as const)(
        "uses sprint creation permission in the empty state for %s",
        role => {
            saveSessionUser({ ...loginUser, role });
            render(
                <MemoryRouter>
                    <AuthProvider>
                        <CrossTeamOverview sprints={[]} />
                    </AuthProvider>
                </MemoryRouter>
            );
            expect(screen.getByText("No sprints yet")).toBeVisible();
            expect(Boolean(screen.queryByText("Create sprint"))).toBe(role === "PRODUCT_OWNER");
        }
    );
});
