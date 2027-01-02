import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { http, HttpResponse } from "msw";

import CreateTicket from "./createTicket";
import buttonStyles from "../../../../components/button/Button.module.css";
import modalStyles from "../../../../components/modal/Modal.module.css";
import { fieldLabels } from "../../../../tests/fieldLabels";
import { server } from "../../../../tests/mocks/server";
import { backlogTickets } from "../../tests/productBacklog.fixtures";

const renderCreateTicket = (tickets = backlogTickets) =>
    render(
        <CreateTicket
            isOpen
            tickets={tickets}
            onClose={() => { }}
            onSuccess={() => { }}
        />
    );

describe("CreateTicket", () => {
    it("keeps the header and the buttons outside the scrolling fields", () => {
        renderCreateTicket();

        const dialog = screen.getByRole("dialog");
        expect(dialog).toBeInTheDocument();
        expect(dialog).toHaveClass(modalStyles.fixedLayout);
        expect(
            within(dialog).queryByRole("button", { name: "Close modal" })
        ).not.toBeInTheDocument();

        expect(
            screen.getByRole("heading", {
                name: "Create new ticket",
            })
        ).toBeInTheDocument();
        expect(dialog).toHaveTextContent("Add a new item to your product backlog.");

        const header = dialog.querySelector<HTMLElement>(`.${modalStyles.header}`);
        const scrollArea = dialog.querySelector<HTMLElement>(`.${modalStyles.scrollArea}`);
        const footer = dialog.querySelector<HTMLElement>(`.${modalStyles.footer}`);
        if (!header || !scrollArea || !footer) {
            throw new Error("The modal layout blocks were not rendered.");
        }
        expect(header).toBeInTheDocument();
        expect(scrollArea).toBeInTheDocument();
        expect(footer).toBeInTheDocument();
        expect(
            within(footer).getByRole("button", { name: "Cancel" })
        ).toHaveClass(buttonStyles.secondary);
    });

    it("keeps priority visible and unchanged when bug is selected", () => {
        renderCreateTicket();

        const priority = within(screen.getByRole("dialog"))
            .getByLabelText(/^Priority/);
        fireEvent.change(priority, { target: { value: "LOW" } });
        fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Type *"), {
            target: { value: "BUG" },
        });
        expect(
            within(screen.getByRole("dialog"))
                .getByLabelText(/^Priority/)
        ).toHaveValue("LOW");

        expect(fieldLabels()).toEqual([
            "Title", "Type", "Found in Version", "Priority",
            "Estimate Points", "Parent", "Description",
        ]);
    });

    it("offers only the parents that the type allows, and none for an epic", () => {
        renderCreateTicket([
            { ...backlogTickets[0], id: 10, type: "EPIC" },
            { ...backlogTickets[0], id: 11, type: "STORY" },
            { ...backlogTickets[0], id: 12, type: "TASK" },
            { ...backlogTickets[0], id: 13, type: "BUG" },
        ]);
        const selectType = (value: string) =>
            fireEvent.change(screen.getByLabelText("Type *"), { target: { value } });
        const parents = () => within(screen.getByLabelText("Parent"))
            .getAllByRole<HTMLOptionElement>("option")
            .map((option) => option.value).filter(Boolean);

        selectType("STORY");
        expect(parents()).toEqual(["10"]);
        for (const type of ["TASK", "BUG"]) {
            selectType(type);
            expect(parents()).toEqual(["10", "11"]);
        }

        selectType("EPIC");

        expect(
            screen.queryByLabelText("Parent")
        ).not.toBeInTheDocument();
    });

    it("prevents submission when Priority has not been selected", () => {
        let postCount = 0;

        server.use(
            http.post("/api/tickets/", () => {
                postCount += 1;
                return HttpResponse.json(
                    { id: 1, title: "Implement login" },
                    { status: 201 }
                );
            })
        );
        renderCreateTicket();
        fireEvent.change(screen.getByLabelText(/^Title/), {
            target: { value: "Implement login" },
        });
        fireEvent.click(
            screen.getByRole("button", { name: "Create ticket" })
        );

        expect(screen.getByText("Priority level is required."))
            .toBeInTheDocument();
        expect(postCount).toBe(0);
    });

    it("requires a ticket title but allows an empty estimate", () => {
        renderCreateTicket();

        fireEvent.click(
            screen.getByRole("button", { name: "Create ticket" })
        );

        expect(
            screen.getByText("Title is required.")
        ).toBeInTheDocument();
        expect(
            screen.queryByText("Estimate points are required.")
        ).not.toBeInTheDocument();
    });

    it("should reject a non-positive or decimal estimate", () => {
        renderCreateTicket();

        fireEvent.change(screen.getByLabelText(/^Title/), {
            target: { value: "Implement login" },
        });

        fireEvent.change(screen.getByLabelText(/^Description$/i), {
            target: { value: "Implement authentication" },
        });

        fireEvent.change(screen.getByLabelText("Estimate Points"), {
            target: { value: "2.5" },
        });

        fireEvent.click(
            screen.getByRole("button", { name: "Create ticket" })
        );

        expect(
            screen.getByText(
                "Estimate must be a positive whole number."
            )
        ).toBeInTheDocument();
    });

    it("should reject text as an estimate instead of creating a ticket without one", () => {
        renderCreateTicket();
        fireEvent.change(screen.getByLabelText(/^Title/), {
            target: { value: "Implement login" },
        });
        fireEvent.change(screen.getByLabelText(/^Priority/), {
            target: { value: "HIGH" },
        });

        // For text in a number field the browser gives an empty value and
        // sets badInput. jsdom doesn't do that by itself.
        const estimate = screen.getByLabelText("Estimate Points");
        fireEvent.change(estimate, { target: { value: "" } });
        Object.defineProperty(estimate, "validity", {
            value: { badInput: true },
        });

        fireEvent.click(
            screen.getByRole("button", { name: "Create ticket" })
        );

        expect(
            screen.getByText(
                "Estimate must be a positive whole number."
            )
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Create ticket" })
        ).toBeEnabled();
    });

    it("previews the description and goes back to the text", () => {
        renderCreateTicket();
        const description = screen.getByLabelText("Description");
        fireEvent.change(description, { target: { value: "**Bold**" } });
        fireEvent.click(screen.getByRole("button", { name: "Preview" }));
        expect(screen.getByText("Bold").tagName).toBe("STRONG");
        fireEvent.click(screen.getByRole("button", { name: "Write" }));
        expect(description).toBeVisible();
        expect(description).toHaveValue("**Bold**");
    });
});
