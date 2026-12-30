import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../../constants/apiEndPoints";
import { routes } from "../../../../router";
import { server } from "../../../../tests/mocks/server";
import { saveSessionUser } from "../../../authentication/authenticationSession";
import { loginUser } from "../../../authentication/tests/authentication.fixtures";
import { backlogTickets } from "../../tests/productBacklog.fixtures";

const [login, pipeline] = backlogTickets;
const ALL_COLUMNS = ["ID", "TYPE", "TITLE", "PRIORITY", "PARENT", "TEAM", "PTS", "STATUS", "ACTIONS"];
const COMPACT_COLUMNS = ["ID", "TYPE", "TITLE", "PRIORITY", "PTS", "STATUS"];

const table = () => screen.getByRole("table");
const row = (title: string) => within(table()).getByText(title).closest("tr")!;
const columns = () => screen.getAllByRole("columnheader").map((column) => column.textContent);
// The read-only drawer. The title has no ID: the delete button tells which ticket is open.
function drawer(id: number) {
    const viewing = screen.getByRole("complementary", { name: "View Ticket" });
    within(viewing).getByRole("button", { name: `Delete ticket #${id}` });
    return viewing;
}
const pressEscape = () => fireEvent.keyDown(document.body, { key: "Escape" });

function expectClosed() {
    expect(screen.queryByRole("complementary", { name: /(View|Edit) Ticket/ })).toBeNull();
    expect(screen.queryByRole("row", { current: true })).toBeNull();
    expect(columns()).toEqual(ALL_COLUMNS);
    expect(screen.getByRole("button", { name: "Collapse menu" })).toBeVisible();
}

// The whole app, because the drawer also collapses the navbar.
async function openBacklog() {
    const router = createMemoryRouter(routes, { initialEntries: ["/productbacklog"] });
    render(<RouterProvider router={router} />);
    await screen.findByText(login.title);
    return router;
}

async function openDrawer() {
    const router = await openBacklog();
    fireEvent.click(row(login.title));
    expect(drawer(login.id)).toBeVisible();
    return router;
}

describe("Ticket drawer (S6-09b)", () => {
    beforeEach(() => {
        sessionStorage.clear();
        saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
        server.use(
            http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json([])),
            http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json([])),
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                const search = new URL(request.url).searchParams.get("search") ?? "";
                return HttpResponse.json(backlogTickets.filter(({ title }) => title.includes(search)));
            }),
            ...backlogTickets.map((ticket) =>
                http.get(API_ENDPOINTS.TICKET_DETAIL(ticket.id), () => HttpResponse.json(ticket))
            )
        );
    });
    afterEach(() => {
        vi.restoreAllMocks();
        sessionStorage.clear();
    });

    it("opens next to the table, highlights the row and makes space", async () => {
        await openBacklog();
        expectClosed();

        fireEvent.click(row(login.title));

        expect(drawer(login.id)).toBeVisible();
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(row(login.title)).toHaveAttribute("aria-current", "true");
        expect(columns()).toEqual(COMPACT_COLUMNS);
        expect(row(login.title).cells).toHaveLength(COMPACT_COLUMNS.length);
        expect(screen.getByRole("button", { name: "Keep menu open" })).toBeVisible();
    });

    it("shows another ticket when its row is clicked", async () => {
        await openDrawer();
        fireEvent.click(row(pipeline.title));

        expect(drawer(pipeline.id)).toBeVisible();
        expect(row(pipeline.title)).toHaveAttribute("aria-current", "true");
        expect(row(login.title)).not.toHaveAttribute("aria-current");
    });

    it("keeps search, filters and reordering available", async () => {
        await openDrawer();
        expect(screen.getAllByRole("button", { name: /Drag ticket/ })).toHaveLength(2);
        expect(screen.getByRole("button", { name: "Ticket Type" })).toBeEnabled();

        fireEvent.change(screen.getByRole("textbox", { name: /Search tickets/ }), {
            target: { value: pipeline.title },
        });
        await waitFor(() => expect(within(table()).queryByText(login.title)).toBeNull());
        // the ticket stays open even if the search hides its row
        expect(drawer(login.id)).toBeVisible();
    });

    it("closes with the hide button", async () => {
        await openDrawer();
        fireEvent.click(screen.getByRole("button", { name: "Hide ticket details" }));
        expectClosed();
    });

    it("closes with Esc", async () => {
        await openDrawer();
        pressEscape();
        expectClosed();
    });

    it("closes when switching to the Archive and back", async () => {
        await openDrawer();
        fireEvent.click(screen.getByRole("button", { name: "Archive" }));
        await screen.findByText(login.title);
        expectClosed();

        fireEvent.click(row(login.title));
        expect(drawer(login.id)).toBeVisible();
        fireEvent.click(screen.getByRole("button", { name: "Product Backlog" }));
        await screen.findByText(login.title);
        expectClosed();
    });

    it("lets Esc close an open filter first", async () => {
        await openDrawer();
        const filter = screen.getByRole("button", { name: "Ticket Type" });
        fireEvent.click(filter);
        pressEscape();
        expect(filter).toHaveAttribute("aria-expanded", "false");
        expect(drawer(login.id)).toBeVisible();

        pressEscape();
        expectClosed();
    });

    it("leaves a collapsed navbar collapsed after closing", async () => {
        await openBacklog();
        fireEvent.click(screen.getByRole("button", { name: "Collapse menu" }));
        fireEvent.click(row(login.title));
        pressEscape();
        expect(screen.getByRole("button", { name: "Keep menu open" })).toBeVisible();
    });

    it("lets the user open the navbar again, and gives it back on another page", async () => {
        const router = await openDrawer();
        fireEvent.click(screen.getByRole("button", { name: "Keep menu open" }));
        expect(screen.getByRole("button", { name: "Collapse menu" })).toBeVisible();
        expect(drawer(login.id)).toBeVisible();

        pressEscape();
        fireEvent.click(row(login.title));
        expect(screen.getByRole("button", { name: "Keep menu open" })).toBeVisible();
        await act(() => router.navigate("/settings"));
        expect(screen.getByRole("button", { name: "Collapse menu" })).toBeVisible();
    });

    it("switches to the edit body with fresh data, and back with Cancel", async () => {
        // counted when sent: the server may still be answering an earlier test
        const fetchSpy = vi.spyOn(globalThis, "fetch");
        const requests = () => fetchSpy.mock.calls
            .filter(([url]) => url === API_ENDPOINTS.TICKET_DETAIL(login.id)).length;
        await openDrawer();
        expect(requests()).toBe(1);
        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));

        const editing = await screen.findByRole("complementary", { name: "Edit Ticket" });
        expect(requests()).toBe(2);
        expect(within(editing).queryByRole("button", { name: "Edit Ticket" })).toBeNull();
        expect(within(editing).queryByRole("button", { name: "Delete ticket #1" })).toBeNull();
        expect(within(editing).getByRole("button", { name: "Hide ticket details" })).toBeVisible();

        fireEvent.click(within(editing).getByRole("button", { name: "Cancel" }));
        expect(drawer(login.id)).toBeVisible();
    });

    it("shows another ticket read-only when its row is clicked while editing", async () => {
        await openDrawer();
        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));
        await screen.findByRole("complementary", { name: "Edit Ticket" });
        fireEvent.click(row(pipeline.title));
        expect(drawer(pipeline.id)).toBeVisible();
    });

    it("ignores the edit data that arrives after another ticket was opened", async () => {
        await openDrawer();
        const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
        const realFetch = globalThis.fetch;
        let answerEdit = (_response: Response) => {};
        vi.spyOn(globalThis, "fetch").mockImplementation((url, options) => {
            if (url === API_ENDPOINTS.TICKET_DETAIL(login.id)) {
                return new Promise((resolve) => { answerEdit = resolve; });
            }
            if (url === API_ENDPOINTS.TICKET_DETAIL(pipeline.id)) {
                return Promise.resolve(Response.json(pipeline));
            }
            return realFetch(url, options);
        });

        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));
        fireEvent.click(row(pipeline.title));
        await settle();
        answerEdit(Response.json(login));
        await settle();
        expect(drawer(pipeline.id)).toBeVisible();
    });

    it("stays read-only and shows the error when the ticket can't be loaded for editing", async () => {
        await openDrawer();
        server.use(http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), () =>
            HttpResponse.json({ detail: "Unable to load ticket details." }, { status: 500 })
        ));
        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));
        expect(await within(drawer(login.id)).findByRole("alert"))
            .toHaveTextContent("Unable to load ticket details.");
    });

    it("closes after deleting its ticket", async () => {
        server.use(http.delete(API_ENDPOINTS.TICKET_DETAIL(login.id), () =>
            new HttpResponse(null, { status: 204 })
        ));
        await openDrawer();
        fireEvent.click(within(drawer(login.id)).getByRole("button", { name: "Delete ticket #1" }));
        fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete ticket" }));
        expect(await screen.findByText("Ticket deleted successfully!")).toBeVisible();
        expectClosed();
    });
});
