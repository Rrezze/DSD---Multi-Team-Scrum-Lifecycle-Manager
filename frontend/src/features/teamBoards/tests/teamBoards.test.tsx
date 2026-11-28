import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import TeamBoards from "../teamBoards";

describe("Team Boards", () => {
    it("renders the team board columns and sprint summary", () => {
        render(<TeamBoards />);

        expect(
            screen.getByRole("heading", { name: "Team Board" })
        ).toBeInTheDocument();
        expect(screen.getByLabelText("Team")).toHaveValue("platform");
        expect(screen.getByLabelText("Sprint")).toHaveValue("5");
        expect(screen.getByText("0 / 21 pts")).toBeInTheDocument();
        expect(screen.getByText("21 / 37 pts")).toBeInTheDocument();
        expect(screen.getAllByRole("region")).toHaveLength(6);
        expect(screen.getByText("Fix token refresh error")).toBeInTheDocument();
    });

    it("filters the board and capacity summary when a team is selected", () => {
        render(<TeamBoards />);

        fireEvent.change(screen.getByLabelText("Team"), {
            target: { value: "qa" },
        });

        expect(screen.getByText("Improve API rate limiting")).toBeInTheDocument();
        expect(screen.getByText("Verify password reset email")).toBeInTheDocument();
        expect(screen.queryByText("Fix token refresh error")).not.toBeInTheDocument();
        expect(screen.getByText("8 / 28 pts")).toBeInTheDocument();
    });

    it("shows the selected sprint's tickets and progress", () => {
        render(<TeamBoards />);

        fireEvent.change(screen.getByLabelText("Sprint"), {
            target: { value: "4" },
        });

        expect(screen.getByText("Add service health dashboard")).toBeInTheDocument();
        expect(screen.getByText("13 / 13 pts")).toBeInTheDocument();
        expect(screen.queryByText("Fix token refresh error")).not.toBeInTheDocument();
    });

    it("opens a ticket and updates its status locally", () => {
        render(<TeamBoards />);

        fireEvent.click(
            screen.getByRole("button", {
                name: "#233 Fix token refresh error, 3 points",
            })
        );

        const dialog = screen.getByRole("dialog");
        expect(
            within(dialog).getByRole("heading", {
                name: "Fix token refresh error",
            })
        ).toBeInTheDocument();

        fireEvent.change(within(dialog).getByLabelText("Status"), {
            target: { value: "DONE" },
        });

        expect(
            within(screen.getByRole("region", { name: "Done" })).getByRole(
                "button",
                { name: "#233 Fix token refresh error, 3 points" }
            )
        ).toBeInTheDocument();
        expect(screen.getByText("3 / 21 pts")).toBeInTheDocument();
    });

    it("moves a dragged ticket into another workflow column", () => {
        render(<TeamBoards />);

        const ticket = screen.getByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        });
        const inProgress = screen.getByRole("region", { name: "In Progress" });

        fireEvent.dragStart(ticket);
        fireEvent.dragOver(inProgress);
        fireEvent.drop(inProgress);

        expect(
            within(inProgress).getByRole("button", {
                name: "#233 Fix token refresh error, 3 points",
            })
        ).toBeInTheDocument();
        expect(screen.getByText("0 / 21 pts")).toBeInTheDocument();
    });
});
