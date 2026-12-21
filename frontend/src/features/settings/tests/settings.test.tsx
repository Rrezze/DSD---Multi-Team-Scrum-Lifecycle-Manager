import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import { createSettingsHandlers } from "./settings.handlers";
import Settings from "../settings";

function changeDateRange(startDate: string, endDate: string) {
    fireEvent.change(screen.getByLabelText("Start date"), {
        target: { value: startDate },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
        target: { value: endDate },
    });
}

describe("Settings", () => {
    beforeEach(() => {
        server.resetHandlers();
        server.use(...createSettingsHandlers());
    });

    it("shows product versions and creates a new version", async () => {
        render(<Settings />);

        expect(await screen.findByText("MVP")).toBeVisible();
        expect(screen.getByRole("heading", { name: "Settings" })).toBeVisible();
        expect(screen.getByRole("columnheader", { name: "NAME" })).toBeVisible();
        expect(screen.getByRole("columnheader", { name: "START DATE" })).toBeVisible();
        expect(screen.getByRole("columnheader", { name: "END DATE" })).toBeVisible();
        expect(screen.getByRole("columnheader", { name: "STATUS" })).toBeVisible();
        expect(screen.getByRole("columnheader", { name: "ACTIONS" })).toBeVisible();
        const table = screen.getByRole("table");
        expect(within(table).getAllByText("Inactive").length).toBe(3);
        expect(within(table).getAllByText("Active").length).toBe(1);
        expect(screen.getByRole("button", { name: "Status" })).toBeVisible();
        expect(screen.getByLabelText("Start date")).toBeVisible();
        expect(screen.getByLabelText("End date")).toBeVisible();

        fireEvent.click(screen.getByRole("button", { name: "Status" }));
        fireEvent.click(screen.getByRole("checkbox", { name: "Active" }));
        expect(within(table).getAllByRole("row")).toHaveLength(2);
        expect(within(table).getByText("Final")).toBeVisible();
        expect(within(table).queryByText("MVP")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("checkbox", { name: "Inactive" }));
        expect(within(table).getAllByRole("row")).toHaveLength(5);

        fireEvent.click(screen.getByRole("checkbox", { name: "Active" }));
        expect(within(table).getAllByRole("row")).toHaveLength(4);
        expect(within(table).queryByText("Final")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("checkbox", { name: "Inactive" }));
        expect(within(table).getAllByRole("row")).toHaveLength(5);
        expect(within(table).getByText("MVP")).toBeVisible();

        fireEvent.click(screen.getByRole("button", { name: "+ Create Version" }));
        expect(await screen.findByRole("heading", { name: "Create Version" })).toBeVisible();

        fireEvent.change(screen.getByLabelText("Name"), {
            target: { value: "Release 1" },
        });
        fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Start date"), {
            target: { value: "2027-01-01" },
        });
        fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("End date"), {
            target: { value: "2027-01-14" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(await screen.findByText("Release 1")).toBeVisible();
    });

    it("filters by overlapping date ranges and excludes versions outside the range", async () => {
        render(<Settings />);
        await screen.findByText("MVP");

        changeDateRange("2026-11-10", "2026-11-20");

        const table = screen.getByRole("table");
        expect(within(table).getByText("MVP")).toBeVisible();
        expect(within(table).getByText("Alpha")).toBeVisible();
        expect(within(table).queryByText("Beta")).not.toBeInTheDocument();
        expect(within(table).queryByText("Final")).not.toBeInTheDocument();
    });

    it("does not filter until both dates are provided", async () => {
        render(<Settings />);
        await screen.findByText("MVP");

        fireEvent.change(screen.getByLabelText("Start date"), {
            target: { value: "2026-11-20" },
        });

        expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(5);
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("rejects an end date earlier than the start date", async () => {
        render(<Settings />);
        await screen.findByText("MVP");

        changeDateRange("2026-11-20", "2026-11-19");

        expect(screen.getByLabelText("End date")).toHaveAttribute("aria-invalid", "true");
        expect(screen.getByRole("alert")).toHaveTextContent(
            "End date must be on or after the start date."
        );
        expect(screen.getByText("No product versions match these filters.")).toBeVisible();
    });

    it("clears the selected date range", async () => {
        render(<Settings />);
        await screen.findByText("MVP");

        changeDateRange("2026-11-10", "2026-11-20");
        expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(3);

        fireEvent.click(screen.getByRole("button", { name: "Clear date range" }));

        expect(screen.getByLabelText("Start date")).toHaveValue("");
        expect(screen.getByLabelText("End date")).toHaveValue("");
        expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(5);
    });

    it("combines search, status, and date filters", async () => {
        render(<Settings />);
        await screen.findByText("MVP");

        fireEvent.change(screen.getByRole("textbox", { name: "Search version" }), {
            target: { value: "Alpha" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Status" }));
        fireEvent.click(screen.getByRole("checkbox", { name: "Inactive" }));
        changeDateRange("2026-11-10", "2026-11-20");

        const table = screen.getByRole("table");
        expect(within(table).getByText("Alpha")).toBeVisible();
        expect(within(table).queryByText("MVP")).not.toBeInTheDocument();
        expect(within(table).queryByText("Beta")).not.toBeInTheDocument();
        expect(within(table).queryByText("Final")).not.toBeInTheDocument();
    });

    it("opens a version from a table row", async () => {
        render(<Settings />);

        const name = await screen.findByText("MVP");
        fireEvent.click(name.closest("tr") as HTMLTableRowElement);

        expect(await screen.findByRole("heading", { name: "View Version" })).toBeVisible();
        expect(screen.queryByText("Description")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Edit Version" }));
        expect(await screen.findByRole("heading", { name: "Edit Version" })).toBeVisible();
        expect(screen.getByLabelText("Name")).toHaveValue("MVP");
    });

    it("updates a version and reflects the backend current-version status", async () => {
        render(<Settings />);

        const name = await screen.findByText("MVP");
        fireEvent.click(name.closest("tr") as HTMLTableRowElement);
        fireEvent.click(await screen.findByRole("button", { name: "Edit Version" }));
        fireEvent.click(screen.getByLabelText("set as current"));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        const currentRow = screen.getByText("MVP").closest("tr") as HTMLTableRowElement;
        await waitFor(() => {
            expect(within(currentRow).getByText("Active")).toBeVisible();
        });
        const finalRow = screen.getByText("Final").closest("tr") as HTMLTableRowElement;
        expect(within(finalRow).getByText("Inactive")).toBeVisible();
    });

    it("opens delete confirmation without opening the version modal", async () => {
        render(<Settings />);

        fireEvent.click(await screen.findByRole("button", { name: "Delete MVP" }));

        expect(await screen.findByRole("heading", { name: "Delete product version" })).toBeVisible();
        expect(screen.queryByRole("heading", { name: "View Version" })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Delete" }));
        expect(await screen.findByText("Alpha")).toBeVisible();
        await waitFor(() => expect(screen.queryAllByText("MVP")).toHaveLength(0));
    });

    it("shows the backend reason when a version cannot be deleted", async () => {
        server.use(
            http.delete(API_ENDPOINTS.VERSION_DETAIL(1), () =>
                HttpResponse.json(
                    { detail: "This version is used by a ticket." },
                    { status: 400 }
                )
            )
        );
        render(<Settings />);

        fireEvent.click(await screen.findByRole("button", { name: "Delete MVP" }));
        fireEvent.click(screen.getByRole("button", { name: "Delete" }));

        expect(await screen.findByRole("alert")).toHaveTextContent(
            "This version is used by a ticket."
        );
    });
});
