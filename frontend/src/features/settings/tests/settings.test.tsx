import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";

import Settings from "../settings";

describe("Settings", () => {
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
        expect(screen.getByLabelText("Status")).toHaveValue("");

        fireEvent.click(screen.getByRole("button", { name: "+ Create Version" }));
        expect(await screen.findByRole("heading", { name: "Create Version" })).toBeVisible();

        fireEvent.change(screen.getByLabelText("Name"), {
            target: { value: "Release 1" },
        });
        fireEvent.change(screen.getByLabelText("Start date"), {
            target: { value: "2027-01-01" },
        });
        fireEvent.change(screen.getByLabelText("End date"), {
            target: { value: "2027-01-14" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(await screen.findByText("Release 1")).toBeVisible();
    });

    it("opens a version from a table row", async () => {
        render(<Settings />);

        const name = await screen.findByText("MVP");
        fireEvent.click(name.closest("tr") as HTMLTableRowElement);

        expect(await screen.findByRole("heading", { name: "View Version" })).toBeVisible();
        expect(screen.getByText("Minimum viable product release.")).toBeVisible();

        fireEvent.click(screen.getByRole("button", { name: "Edit Version" }));
        expect(await screen.findByRole("heading", { name: "Edit Version" })).toBeVisible();
        expect(screen.getByLabelText("Name")).toHaveValue("MVP");
    });

    it("opens delete confirmation without opening the version modal", async () => {
        render(<Settings />);

        fireEvent.click(await screen.findByRole("button", { name: "Delete MVP" }));

        expect(await screen.findByRole("heading", { name: "Delete product version" })).toBeVisible();
        expect(screen.queryByRole("heading", { name: "View Version" })).not.toBeInTheDocument();
    });
});
