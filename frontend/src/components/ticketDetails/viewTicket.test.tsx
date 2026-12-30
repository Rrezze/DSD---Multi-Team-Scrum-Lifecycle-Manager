import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import ViewTicket from "./viewTicket";
import { backlogTickets } from "../../features/productBacklog/tests/productBacklog.fixtures";

const ticket = { ...backlogTickets[0], created_by_name: "Ana Horvat" };

function renderPopUp(props: { canEdit?: boolean; headerTitle?: string } = {}) {
    const onClose = vi.fn();
    const onEdit = vi.fn();
    render(<ViewTicket ticket={ticket} teams={[]} onClose={onClose} onEdit={onEdit} {...props} />);
    return { dialog: screen.getByRole("dialog"), onClose, onEdit };
}

// The fields have their own tests in ticketFields.test.tsx
describe("ViewTicket", () => {
    it("opens the ticket in a pop-up with its creator and its fields", () => {
        const { dialog, onClose } = renderPopUp();

        expect(within(dialog).getByRole("heading", { name: "View Ticket #1" })).toBeVisible();
        expect(within(dialog).getByText("Created by: Ana Horvat")).toBeVisible();
        expect(within(dialog).getByText(ticket.title)).toBeVisible();

        fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
        expect(onClose).toHaveBeenCalledOnce();
    });

    it("offers Edit only to who can edit", () => {
        const { dialog } = renderPopUp();
        expect(within(dialog).queryByRole("button", { name: "Edit Ticket" })).toBeNull();
    });

    it("passes the ticket to Edit and shows the title of the page", () => {
        const { onEdit } = renderPopUp({ canEdit: true, headerTitle: "Ticket #1" });

        expect(screen.getByRole("heading", { name: "Ticket #1" })).toBeVisible();
        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));
        expect(onEdit).toHaveBeenCalledWith(ticket);
    });
});
