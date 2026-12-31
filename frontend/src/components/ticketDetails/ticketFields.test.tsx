import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import TicketFields from "./ticketFields";
import styles from "./ticketFields.module.css";
import { backlogTickets } from "../../features/productBacklog/tests/productBacklog.fixtures";
import { fieldLabels } from "../../tests/fieldLabels";

describe("TicketFields", () => {
    it("shows every field in the agreed order", () => {
        const { container } = render(
            <TicketFields
                ticket={{
                    ...backlogTickets[0],
                    type: "BUG",
                    status: "DONE",
                    sprint: null,
                    assignee_names: ["Ana Horvat"],
                }}
                teams={[]}
                showPriority
            />
        );

        expect(fieldLabels(container)).toEqual([
            "Title", "Type", "Found in Version", "Priority", "Estimate Points",
            "Status", "Done in Version", "Parent", "Description", "Sprint",
            "Assigned Sprint", "Assigned Teams", "Assignees",
        ]);
        // next to a version, the field takes half of the row
        for (const name of ["Type", "Status"]) {
            expect(screen.getByText(name).parentElement)
                .not.toHaveClass(styles.fullWidth);
        }
    });

    it("shows the names of the parent, the status and the assignees", () => {
        const ticket = {
            ...backlogTickets[0],
            type: "TASK" as const,
            status: "IN_QA",
            parent: 14,
            parent_type: "STORY" as const,
            parent_title: "Edit my profile",
        };
        const view = (assignee_names: string[]) => (
            <TicketFields
                ticket={{ ...ticket, assignee_names }}
                teams={[]}
            />
        );
        const { rerender } = render(view(["Ana Horvat"]));

        expect(screen.getByText("(#14 - Story) Edit my profile")).toBeVisible();
        expect(screen.getByText("In QA")).toBeVisible();
        expect(screen.getByText("Ana Horvat")).toBeVisible();

        rerender(view([]));
        expect(screen.getByText("Unassigned")).toBeVisible();
    });

    it("leaves no gaps when optional fields are missing", () => {
        const { container } = render(
            <TicketFields
                ticket={{ ...backlogTickets[0], type: "EPIC", parent: null, sprint: undefined }}
                teams={[]}
                showPriority
            />
        );

        // an epic can't have a parent
        expect(fieldLabels(container)).toEqual([
            "Title", "Type", "Priority", "Estimate Points", "Status", "Description",
            "Sprint", "Assigned Teams",
        ]);
        for (const name of ["Type", "Status"]) {
            expect(screen.getByText(name).parentElement)
                .toHaveClass(styles.fullWidth);
        }
    });

    it("pairs Priority with Estimate and keeps Description full-width", () => {
        render(
            <TicketFields
                ticket={backlogTickets[0]}
                teams={[]}
                showPriority
            />
        );

        const priorityField = screen.getByText("Priority", { exact: true })
            .parentElement;
        const estimateField = screen.getByText("Estimate Points")
            .parentElement;
        const descriptionField = screen.getByText("Description", { exact: true })
            .closest("details");
        const teamsField = screen.getByText("Assigned Teams")
            .parentElement;

        expect(priorityField?.nextElementSibling).toBe(estimateField);
        expect(descriptionField).toHaveClass(styles.fullWidth);
        expect(teamsField?.closest("details")).toHaveClass(styles.fullWidth);
    });

    it("reflows fields when Priority and Parent are unavailable", () => {
        const { parent: _parent, ...ticketWithoutParent } = backlogTickets[0];

        render(
            <TicketFields
                ticket={ticketWithoutParent}
                teams={[]}
            />
        );

        const estimateField = screen.getByText("Estimate Points")
            .parentElement;
        const statusField = screen.getByText("Status", { exact: true })
            .parentElement;

        expect(estimateField?.nextElementSibling).toBe(statusField);
        expect(screen.queryByText("Priority", { exact: true }))
            .not.toBeInTheDocument();
        expect(screen.queryByText("Parent", { exact: true }))
            .not.toBeInTheDocument();
    });

    it("hides Priority in the shared view by default", () => {
        render(
            <TicketFields
                ticket={backlogTickets[0]}
                teams={[]}
            />
        );

        expect(screen.queryByText("Priority")).not.toBeInTheDocument();
    });

    it("shows the versions that come with the ticket", () => {
        render(
            <TicketFields
                ticket={{
                    ...backlogTickets[0],
                    type: "BUG",
                    status: "DONE",
                    found_in_name: "Winter Release",
                    completed_in_version_name: "Spring Release",
                }}
                teams={[]}
            />
        );

        expect(screen.getByText("Winter Release")).toBeVisible();
        expect(screen.getByText("Spring Release")).toBeVisible();
    });

    it("shows a dash for a completed ticket without a version", () => {
        render(
            <TicketFields
                ticket={{
                    ...backlogTickets[0],
                    status: "DONE",
                    completed_in_version_name: null,
                }}
                teams={[]}
            />
        );

        const doneVersionField = screen.getByText("Done in Version").parentElement;
        expect(within(doneVersionField as HTMLElement).getByText("-")).toBeVisible();
    });

    it("does not show Done in Version for tickets that are not done", () => {
        render(
            <TicketFields
                ticket={{
                    ...backlogTickets[0],
                    completed_in_version_name: "Spring Release",
                }}
                teams={[]}
            />
        );

        expect(screen.queryByText("Done in Version")).not.toBeInTheDocument();
    });

    it("continues rendering tickets when completed_in_version is absent", () => {
        render(
            <TicketFields
                ticket={backlogTickets[0]}
                teams={[]}
            />
        );

        expect(screen.getByText("Implement login")).toBeVisible();
        expect(screen.queryByText("Done in Version")).not.toBeInTheDocument();
    });

    it.each(["", "  ", null])("says when there is no description (%j)", (description) => {
        render(<TicketFields ticket={{ ...backlogTickets[0], description }} teams={[]} />);
        expect(screen.getByText("No description provided.")).toBeVisible();
    });

    it("shows the description formatted", () => {
        render(<TicketFields ticket={{ ...backlogTickets[0], description: "**Bold**" }} teams={[]} />);
        expect(screen.getByText("Bold").tagName).toBe("STRONG");
    });

    it("opens and closes the description", () => {
        render(
            <TicketFields
                ticket={backlogTickets[0]}
                teams={[]}
            />
        );

        const text = screen.getByText(backlogTickets[0].description!);
        expect(text).toBeVisible();
        fireEvent.click(screen.getByText("Description"));
        expect(text).not.toBeVisible();
        fireEvent.click(screen.getByText("Description"));
        expect(text).toBeVisible();
    });
});
