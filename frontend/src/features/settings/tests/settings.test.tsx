import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it } from "vitest";
import { delay, http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import { AuthProvider } from "../../authentication/authContext";
import { createSettingsHandlers } from "./settings.handlers";
import Settings from "../settings";

type UserRole = "PRODUCT_OWNER" | "DEVELOPER" | "ENGINEERING_MANAGER";

function renderSettings(role: UserRole = "PRODUCT_OWNER") {
    sessionStorage.setItem("scrumflow.user", JSON.stringify({
        id: 1,
        username: role.toLowerCase(),
        name: role,
        role,
    }));
    return render(
        <AuthProvider>
            <Settings />
        </AuthProvider>
    );
}

function changeDateRange(startDate: string, releaseDate: string) {
    fireEvent.change(screen.getByLabelText("Start date"), {
        target: { value: startDate },
    });
    fireEvent.change(screen.getByLabelText("Release date"), {
        target: { value: releaseDate },
    });
}

describe("Settings", () => {
    beforeEach(() => {
        sessionStorage.clear();
        server.resetHandlers();
        server.use(...createSettingsHandlers());
    });

    it("shows the loading spinner while the versions load", async () => {
        // Slow response, then the usual handler answers.
        server.use(http.get(API_ENDPOINTS.VERSIONS, async () => { await delay(600); }));
        renderSettings();

        expect(await screen.findByText("Loading settings...")).toBeInTheDocument();
        await waitFor(() =>
            expect(screen.queryByText("Loading settings...")).not.toBeInTheDocument()
        );
        expect(screen.getByText("MVP")).toBeInTheDocument();
    });

    it("shows product versions and creates a new version", async () => {
        renderSettings();

        expect(await screen.findByText("MVP")).toBeVisible();
        expect(screen.getByRole("heading", { name: "Settings" })).toBeVisible();
        expect(screen.getByRole("columnheader", { name: "NAME" })).toBeVisible();
        expect(screen.getByRole("columnheader", { name: "START DATE" })).toBeVisible();
        expect(screen.getByRole("columnheader", { name: "RELEASE DATE" })).toBeVisible();
        expect(screen.getByRole("columnheader", { name: "STATUS" })).toBeVisible();
        expect(screen.getByRole("columnheader", { name: "ACTIONS" })).toBeVisible();
        const table = screen.getByRole("table");
        expect(within(table).getAllByText("Inactive").length).toBe(3);
        expect(within(table).getAllByText("Active").length).toBe(1);
        expect(screen.getByRole("button", { name: "Status" })).toBeVisible();
        expect(screen.getByLabelText("Start date")).toBeVisible();
        expect(screen.getByLabelText("Release date")).toBeVisible();

        fireEvent.click(screen.getByRole("button", { name: "Status" }));
        fireEvent.click(screen.getByRole("checkbox", { name: "Active" }));
        await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(2));
        expect(within(table).getByText("Final")).toBeVisible();
        expect(within(table).queryByText("MVP")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("checkbox", { name: "Inactive" }));
        await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(5));

        fireEvent.click(screen.getByRole("checkbox", { name: "Active" }));
        await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(4));
        expect(within(table).queryByText("Final")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("checkbox", { name: "Inactive" }));
        await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(5));
        expect(within(table).getByText("MVP")).toBeVisible();

        fireEvent.click(screen.getByRole("button", { name: "+ Create Version" }));
        expect(await screen.findByRole("heading", { name: "Create Version" })).toBeVisible();

        fireEvent.change(screen.getByLabelText("Name *"), {
            target: { value: "Release 1" },
        });
        fireEvent.change(screen.getByLabelText("Description"), {
            target: { value: "Release 1 notes" },
        });
        fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Start date *"), {
            target: { value: "2027-01-01" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(await screen.findByText("Release 1")).toBeVisible();
        expect(within(screen.getByRole("table")).getByText("-")).toBeVisible();
        fireEvent.click(screen.getByText("Release 1").closest("tr") as HTMLTableRowElement);
        expect(await screen.findByText("Release 1 notes")).toBeVisible();
    });

    it("shows form validation errors below the invalid fields", async () => {
        renderSettings();

        fireEvent.click(screen.getByRole("button", { name: "+ Create Version" }));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        const dialog = screen.getByRole("dialog");
        expect(within(dialog).getByText("Name is required.")).toBeVisible();
        expect(within(dialog).getByText("Start date is required.")).toBeVisible();
        expect(screen.getByLabelText("Name *")).toHaveAttribute("aria-invalid", "true");
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("enables release date after start date and rejects a date before it", async () => {
        renderSettings();
        await screen.findByText("MVP");

        fireEvent.click(screen.getByRole("button", { name: "+ Create Version" }));

        const dialog = screen.getByRole("dialog");
        const startDate = within(dialog).getByLabelText("Start date *");
        const releaseDate = within(dialog).getByLabelText("Release date");
        expect(releaseDate).toBeDisabled();

        fireEvent.change(startDate, { target: { value: "2027-02-02" } });
        expect(releaseDate).toBeEnabled();
        expect(releaseDate).toHaveAttribute("min", "2027-02-02");

        fireEvent.change(within(dialog).getByLabelText("Name *"), {
            target: { value: "Invalid release" },
        });
        fireEvent.change(releaseDate, { target: { value: "2027-02-01" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        expect(within(dialog).getByText(
            "Release date must be on or after the start date."
        )).toBeVisible();
        expect(releaseDate).toHaveAttribute("aria-invalid", "true");
    });

    it.each(["DEVELOPER", "ENGINEERING_MANAGER"] as const)(
        "allows %s to view versions but not manage them",
        async (role) => {
            renderSettings(role);

            const table = screen.getByRole("table");
            const versionName = await within(table).findByText("MVP");
            expect(screen.queryByRole("button", { name: "+ Create Version" })).toBeNull();
            expect(within(table).queryByRole("button", { name: "Delete MVP" })).toBeNull();
            expect(within(table).queryByRole("columnheader", { name: "ACTIONS" })).toBeNull();

            fireEvent.click(versionName.closest("tr") as HTMLTableRowElement);

            const dialog = await screen.findByRole("dialog");
            expect(within(dialog).getByRole("heading", { name: "View Version" })).toBeVisible();
            expect(within(dialog).getByText("Description")).toBeVisible();
            expect(within(dialog).getByRole("button", { name: "Close" })).toBeVisible();
            expect(within(dialog).queryByRole("button", { name: "Edit Version" })).toBeNull();
        }
    );

    it("orders versions by start date rather than name or API order", async () => {
        server.use(
            http.get(API_ENDPOINTS.VERSIONS, () =>
                HttpResponse.json([
                    {
                        id: 21,
                        name: "Alpha",
                        description: "",
                        is_current: false,
                        start_date: "2026-12-01",
                        end_date: null,
                        created_at: "2026-11-01T10:00:00Z",
                    },
                    {
                        id: 22,
                        name: "Zulu",
                        description: "",
                        is_current: false,
                        start_date: "2026-11-01",
                        end_date: null,
                        created_at: "2026-11-01T10:00:00Z",
                    },
                ])
            )
        );
        renderSettings();

        const table = screen.getByRole("table");
        await within(table).findByText("Zulu");
        await within(table).findByText("Alpha");
        const rows = within(table).getAllByRole("row");
        expect(rows.slice(1).map((row) => row.textContent)).toEqual([
            expect.stringContaining("Zulu"),
            expect.stringContaining("Alpha"),
        ]);
    });

    it("filters by overlapping date ranges and excludes versions outside the range", async () => {
        renderSettings();
        await screen.findByText("MVP");

        changeDateRange("2026-11-10", "2026-11-20");

        const table = screen.getByRole("table");
        await waitFor(() => {
            expect(within(table).getByText("MVP")).toBeVisible();
            expect(within(table).getByText("Alpha")).toBeVisible();
            expect(within(table).queryByText("Beta")).not.toBeInTheDocument();
            expect(within(table).queryByText("Final")).not.toBeInTheDocument();
        });
    });

    it("filters by start date without a release date", async () => {
        renderSettings();
        await screen.findByText("MVP");

        fireEvent.change(screen.getByLabelText("Start date"), {
            target: { value: "2026-11-20" },
        });

        const table = screen.getByRole("table");
        await waitFor(() => {
            expect(within(table).queryByText("MVP")).not.toBeInTheDocument();
            expect(within(table).getByText("Alpha")).toBeVisible();
            expect(within(table).getByText("Beta")).toBeVisible();
            expect(within(table).getByText("Final")).toBeVisible();
        });
    });

    it("filters by release date without a start date", async () => {
        renderSettings();
        await screen.findByText("MVP");

        fireEvent.change(screen.getByLabelText("Release date"), {
            target: { value: "2026-11-20" },
        });

        const table = screen.getByRole("table");
        await waitFor(() => {
            expect(within(table).getByText("MVP")).toBeVisible();
            expect(within(table).getByText("Alpha")).toBeVisible();
            expect(within(table).queryByText("Beta")).not.toBeInTheDocument();
            expect(within(table).queryByText("Final")).not.toBeInTheDocument();
        });
    });

    it("rejects an end date earlier than the start date", async () => {
        renderSettings();
        await screen.findByText("MVP");

        changeDateRange("2026-11-20", "2026-11-19");

        expect(screen.getByLabelText("Release date")).toHaveAttribute("aria-invalid", "true");
        expect(screen.getByRole("alert")).toHaveTextContent(
            "Release date must be on or after the start date."
        );
        expect(screen.getByText("No product versions match these filters.")).toBeVisible();
    });

    it("does not show a clear date range button", async () => {
        renderSettings();
        await screen.findByText("MVP");

        expect(
            screen.queryByRole("button", { name: "Clear date range" })
        ).not.toBeInTheDocument();
    });

    it("combines search, status, and date filters", async () => {
        renderSettings();
        await screen.findByText("MVP");

        fireEvent.change(screen.getByRole("textbox", { name: "Search version" }), {
            target: { value: "Alpha" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Status" }));
        fireEvent.click(screen.getByRole("checkbox", { name: "Inactive" }));
        changeDateRange("2026-11-10", "2026-11-20");

        const table = screen.getByRole("table");
        await waitFor(() => {
            expect(within(table).getByText("Alpha")).toBeVisible();
            expect(within(table).queryByText("MVP")).not.toBeInTheDocument();
            expect(within(table).queryByText("Beta")).not.toBeInTheDocument();
            expect(within(table).queryByText("Final")).not.toBeInTheDocument();
        });
    });

    it("opens a version from a table row", async () => {
        renderSettings();

        const name = await screen.findByText("MVP");
        fireEvent.click(name.closest("tr") as HTMLTableRowElement);

        expect(await screen.findByRole("heading", { name: "View Version" })).toBeVisible();
        const dialog = screen.getByRole("dialog");
        expect(within(dialog).getByText("Description")).toBeVisible();
        expect(within(dialog).queryByRole("button", { name: "Close modal" })).not.toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: "Close" })).toBeVisible();
        expect(within(dialog).getByText("MVP").tagName).not.toBe("STRONG");

        fireEvent.click(screen.getByRole("button", { name: "Edit Version" }));
        expect(await screen.findByRole("heading", { name: "Edit Version" })).toBeVisible();
        expect(screen.getByLabelText("Name *")).toHaveValue("MVP");
        expect(screen.getByLabelText("Description")).toBeVisible();
        expect(screen.queryByRole("button", { name: "Close modal" })).not.toBeInTheDocument();
    });

    it("resets modal content when opening a different version", async () => {
        renderSettings();

        const mvp = await screen.findByText("MVP");
        fireEvent.click(mvp.closest("tr") as HTMLTableRowElement);
        const viewDialog = await screen.findByRole("dialog");
        expect(await within(viewDialog).findByText("MVP release notes.")).toBeVisible();

        fireEvent.click(within(viewDialog).getByRole("button", { name: "Edit Version" }));
        fireEvent.change(screen.getByLabelText("Name *"), {
            target: { value: "Unsaved MVP name" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        const alpha = screen.getByText("Alpha");
        fireEvent.click(alpha.closest("tr") as HTMLTableRowElement);
        const alphaDialog = await screen.findByRole("dialog");
        expect(await within(alphaDialog).findByText("Alpha release notes.")).toBeVisible();
        expect(within(alphaDialog).getByText("Alpha")).toBeVisible();
        expect(within(alphaDialog).queryByText("Unsaved MVP name")).not.toBeInTheDocument();
    });

    it("updates a version and reflects the backend current-version status", async () => {
        renderSettings();

        const name = await screen.findByText("MVP");
        fireEvent.click(name.closest("tr") as HTMLTableRowElement);
        fireEvent.click(await screen.findByRole("button", { name: "Edit Version" }));
        fireEvent.change(screen.getByLabelText("Description"), {
            target: { value: "Updated MVP notes" },
        });
        fireEvent.click(screen.getByLabelText("set as current"));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        const currentRow = screen.getByText("MVP").closest("tr") as HTMLTableRowElement;
        await waitFor(() => {
            expect(within(currentRow).getByText("Active")).toBeVisible();
        });
        const finalRow = screen.getByText("Final").closest("tr") as HTMLTableRowElement;
        expect(within(finalRow).getByText("Inactive")).toBeVisible();

        fireEvent.click(screen.getByText("MVP").closest("tr") as HTMLTableRowElement);
        expect(await screen.findByText("Updated MVP notes")).toBeVisible();
    });

    it("locks the active checkbox and displays backend field errors", async () => {
        server.use(
            http.patch(API_ENDPOINTS.VERSION_DETAIL(4), () =>
                HttpResponse.json(
                    { is_current: "At least one version must remain active." },
                    { status: 400 }
                )
            )
        );
        renderSettings();

        fireEvent.click(await screen.findByText("Final"));
        fireEvent.click(await screen.findByRole("button", { name: "Edit Version" }));

        const dialog = screen.getByRole("dialog");
        const currentCheckbox = within(dialog).getByRole("checkbox", { name: "set as current" });
        expect(currentCheckbox).toBeChecked();
        expect(currentCheckbox).toBeDisabled();

        fireEvent.change(within(dialog).getByLabelText("Name *"), {
            target: { value: "Final release" },
        });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        expect(await screen.findByRole("alert")).toHaveTextContent(
            "At least one version must remain active."
        );
    });

    it("deletes a version only after the confirmation, without opening its modal", async () => {
        renderSettings();

        fireEvent.click(await screen.findByRole("button", { name: "Delete MVP" }));

        expect(await screen.findByRole("heading", { name: "Delete product version" })).toBeVisible();
        expect(screen.queryByRole("heading", { name: "View Version" })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(screen.queryByRole("heading", { name: "Delete product version" })).toBeNull();
        expect(screen.getByText("MVP")).toBeVisible();

        fireEvent.click(screen.getByRole("button", { name: "Delete MVP" }));
        fireEvent.click(screen.getByRole("button", { name: "Delete" }));
        expect(await screen.findByText("Alpha")).toBeVisible();
        await waitFor(() => expect(screen.queryAllByText("MVP")).toHaveLength(0));
    });

    it("shows the backend reason when a version cannot be deleted", async () => {
        server.use(
            http.delete(API_ENDPOINTS.VERSION_DETAIL(1), () =>
                HttpResponse.json(
                    { detail: "This version is used by a ticket and can't be deleted." },
                    { status: 400 }
                )
            )
        );
        renderSettings();

        fireEvent.click(await screen.findByRole("button", { name: "Delete MVP" }));
        fireEvent.click(screen.getByRole("button", { name: "Delete" }));

        expect(await screen.findByRole("alert")).toHaveTextContent(
            "This version is used by a ticket and can't be deleted."
        );
    });
});
