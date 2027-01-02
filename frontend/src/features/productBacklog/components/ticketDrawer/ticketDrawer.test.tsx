import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { http, HttpResponse } from "msw";

import TicketDrawer from "./ticketDrawer";
import { fieldLabels } from "../../../../tests/fieldLabels";
import API_ENDPOINTS from "../../../../constants/apiEndPoints";
import { routes } from "../../../../router";
import { server } from "../../../../tests/mocks/server";
import { saveSessionUser } from "../../../authentication/authenticationSession";
import { sprintFixtures } from "../../../sprintPlanning/tests/sprintPlanning.fixtures";
import { loginUser } from "../../../authentication/tests/authentication.fixtures";
import { backlogTickets } from "../../tests/productBacklog.fixtures";

const [login, pipeline] = backlogTickets;
const ALL_COLUMNS = ["ID", "TYPE", "TITLE", "PRIORITY", "PARENT", "TEAM", "PTS", "STATUS", "ACTIONS"];
const COMPACT_COLUMNS = ["ID", "TYPE", "TITLE", "PRIORITY", "PTS", "STATUS"];

const table = () => screen.getByRole("table");
const row = (title: string) => within(table()).getByText(title).closest("tr")!;
const columns = () => screen.getAllByRole("columnheader").map((column) => column.textContent);
// The read-only drawer
const drawer = (id: number) => screen.getByRole("complementary", { name: `View Ticket #${id}` });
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

describe("Ticket drawer (S6-09b, S6-10, S6-11)", () => {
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

    it("shows a spinner, and not the data of the row, until the ticket arrives", async () => {
        let answer = () => {};
        const answered = new Promise<void>((resolve) => { answer = resolve; });
        server.use(http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), async () => {
            await answered;
            return HttpResponse.json({ ...login, title: "Fresh title", created_by_name: "Ana Horvat" });
        }));
        await openDrawer();

        expect(within(drawer(login.id)).getByRole("status")).toHaveTextContent("Loading ticket details...");
        expect(within(drawer(login.id)).queryByText(login.title)).toBeNull();

        answer();
        expect(await within(drawer(login.id)).findByText("Fresh title")).toBeVisible();
        expect(within(drawer(login.id)).getByText("Created by: Ana Horvat")).toBeVisible();
        expect(within(drawer(login.id)).queryByRole("status")).toBeNull();

        // the next ticket never shows the fields of the previous one
        fireEvent.click(row(pipeline.title));
        expect(within(drawer(pipeline.id)).queryByText("Fresh title")).toBeNull();
        expect(await within(drawer(pipeline.id)).findByText(pipeline.title)).toBeVisible();
    });

    it.each([
        [5, "Sprint 5"],
        [3, "Sprint 3"],
        [null, "No sprint"],
    ])("shows sprint %s, the priority and the teams", async (sprint, name) => {
        const teams = [
            { id: 1, name: "T".repeat(60), description: "", is_active: true },
            { id: 2, name: "Legacy Team", description: "", is_active: false },
        ];
        server.use(
            http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json(sprintFixtures)),
            http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json(teams)),
            http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), () =>
                HttpResponse.json({ ...login, sprint, teams: [1, 2] })
            )
        );
        await openDrawer();
        const details = within(drawer(login.id));

        expect((await details.findByText("Assigned Sprint")).parentElement).toHaveTextContent(name);
        expect(details.getByText("Priority").parentElement).toHaveTextContent("High");
        // the names are cut together, the full ones are in the tooltip
        expect(details.getByText(`${"T".repeat(40)}...`))
            .toHaveAttribute("title", `${"T".repeat(60)}, Legacy Team`);
    });

    it("shows only the error when the ticket can't be loaded, and tries again from the row", async () => {
        server.use(http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), () =>
            HttpResponse.json({ detail: "Unable to load ticket details." }, { status: 500 })
        ));
        await openDrawer();

        expect(await within(drawer(login.id)).findByRole("alert"))
            .toHaveTextContent("Unable to load ticket details.");
        expect(within(drawer(login.id)).queryByRole("status")).toBeNull();
        expect(within(drawer(login.id)).queryByText("Title")).toBeNull();

        server.use(http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), () => HttpResponse.json(login)));
        fireEvent.click(row(login.title));
        expect(await within(drawer(login.id)).findByText(login.title)).toBeVisible();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("shows the latest data in the row too, and in the rows of its children", async () => {
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () =>
                HttpResponse.json([login, { ...pipeline, parent: login.id }])
            ),
            http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), () =>
                HttpResponse.json({ ...login, title: "Fresh title" })
            )
        );
        await openDrawer();
        expect(await within(table()).findByText("Fresh title")).toBeVisible();
        expect(within(table()).queryByText(login.title)).toBeNull();

        pressEscape();
        expect(row(pipeline.title)).toHaveTextContent("Fresh title");
    });

    it("removes the row of a ticket that someone else deleted", async () => {
        await openBacklog();
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () => HttpResponse.json([pipeline])),
            http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), () =>
                HttpResponse.json({ detail: "No Ticket matches the given query." }, { status: 404 })
            )
        );
        fireEvent.click(row(login.title));

        expect(await within(drawer(login.id)).findByRole("alert"))
            .toHaveTextContent("No Ticket matches the given query. It may have been deleted.");
        await waitFor(() => expect(within(table()).queryByText(login.title)).toBeNull());
        expect(row(pipeline.title)).toBeVisible();
    });

    it.each(["DEVELOPER", "PRODUCT_OWNER", "ENGINEERING_MANAGER"] as const)(
        "offers Edit and Delete to %s (BL-9)",
        async (role) => {
            saveSessionUser({ ...loginUser, role });
            await openDrawer();
            expect(within(drawer(login.id)).getByRole("button", { name: "Edit Ticket" })).toBeVisible();
            expect(within(drawer(login.id)).getByRole("button", { name: "Delete ticket #1" })).toBeVisible();
        }
    );

    it("hides Edit and Delete without the permission", () => {
        render(
            <TicketDrawer
                ticket={login}
                detail={login}
                teams={[]}
                sprints={[]}
                mode="view"
                archiveMode={false}
                error=""
                closeOnEscape
                onClose={() => { }}
                edit={{
                    tickets: [],
                    isLoadingSprints: false,
                    sprintsError: "",
                    onSave: async () => { },
                    onCancel: () => { },
                    onStatusChange: () => { },
                }}
            />
        );
        expect(within(drawer(login.id)).getAllByRole("button")).toEqual([
            screen.getByRole("button", { name: "Hide ticket details" }),
        ]);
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
        const requests = (endpoint: string) => fetchSpy.mock.calls
            .filter(([url]) => url === endpoint).length;
        await openDrawer();
        expect(requests(API_ENDPOINTS.TICKET_DETAIL(login.id))).toBe(1);
        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));

        const editing = await screen.findByRole("complementary", { name: "Edit Ticket #1" });
        expect(requests(API_ENDPOINTS.TICKET_DETAIL(login.id))).toBe(2);
        // the teams come from the page
        expect(requests(API_ENDPOINTS.TEAMS)).toBe(1);
        expect(within(editing).queryByRole("button", { name: "Edit Ticket" })).toBeNull();
        expect(within(editing).queryByRole("button", { name: "Delete ticket #1" })).toBeNull();
        expect(within(editing).getByRole("button", { name: "Hide ticket details" })).toBeVisible();

        fireEvent.click(within(editing).getByRole("button", { name: "Cancel" }));
        expect(drawer(login.id)).toBeVisible();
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

    it("keeps the details and shows the error when the ticket can't be loaded for editing", async () => {
        await openDrawer();
        await within(drawer(login.id)).findByText(login.title);
        server.use(http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), () =>
            HttpResponse.json({ detail: "Unable to load ticket details." }, { status: 500 })
        ));
        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));
        expect(await within(drawer(login.id)).findByRole("alert"))
            .toHaveTextContent("Unable to load ticket details.");
        expect(within(drawer(login.id)).getByText(login.title)).toBeVisible();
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

    it("shows the reloaded data of the open ticket, but not while it is being edited", async () => {
        const rename = (title: string) => server.use(http.get(API_ENDPOINTS.TICKETS, () =>
            HttpResponse.json([{ ...login, title }, pipeline])
        ));
        await openDrawer();
        await within(drawer(login.id)).findByText(login.title);
        rename("Renamed");
        fireEvent.click(screen.getByRole("button", { name: "Refresh tickets" }));
        expect(await within(drawer(login.id)).findByText("Renamed")).toBeVisible();
        await within(table()).findByText("Renamed");
        expect(row("Renamed")).toHaveAttribute("aria-current", "true");

        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));
        await screen.findByRole("complementary", { name: "Edit Ticket #1" });
        rename("Renamed again");
        fireEvent.click(screen.getByRole("button", { name: "Refresh tickets" }));
        await within(table()).findByText("Renamed again");
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        // the data loaded for the form
        expect(within(drawer(login.id)).getByText(login.title)).toBeVisible();
    });

    it.each([
        ["TODO", "DONE", "This ticket has been moved to the archive.", "Done"],
        ["DONE", "TODO", "This ticket has been moved back to the product backlog.", "To Do"],
    ])("stays open and tells when its ticket goes from %s to %s", async (before, after, message, label) => {
        let status = before;
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                const done = new URL(request.url).searchParams.get("done") === "true";
                return HttpResponse.json(
                    [{ ...login, status }, pipeline].filter((ticket) => (ticket.status === "DONE") === done)
                );
            }),
            http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), () => HttpResponse.json({ ...login, status }))
        );
        render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ["/productbacklog"] })} />);
        await screen.findByText(pipeline.title);
        if (before === "DONE") fireEvent.click(screen.getByRole("button", { name: "Archive" }));
        fireEvent.click(await within(await screen.findByRole("table")).findByText(login.title));
        await within(drawer(login.id)).findByText(login.title);
        expect(screen.queryByText(message)).toBeNull();

        status = after;
        fireEvent.click(screen.getByRole("button", { name: "Refresh tickets" }));
        expect(await within(drawer(login.id)).findByText(message)).toBeVisible();
        expect(within(drawer(login.id)).getByText("Status").parentElement).toHaveTextContent(label);
        await waitFor(() =>
            expect(screen.queryByRole("row", { current: true })).toBeNull()
        );

        // it stays open in the page where the ticket is now
        fireEvent.click(screen.getByRole("button", {
            name: before === "DONE" ? "Product Backlog" : "Archive",
        }));
        await waitFor(() => expect(row(login.title)).toHaveAttribute("aria-current", "true"));
        expect(within(drawer(login.id)).getByText(login.title)).toBeVisible();
        expect(screen.queryByText(message)).toBeNull();
    });

    it("says that its ticket was deleted by someone else, after a refresh", async () => {
        await openDrawer();
        await within(drawer(login.id)).findByText(login.title);
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () => HttpResponse.json([pipeline])),
            http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), () =>
                HttpResponse.json({ detail: "Not found." }, { status: 404 })
            )
        );
        fireEvent.click(screen.getByRole("button", { name: "Refresh tickets" }));
        expect(await within(drawer(login.id)).findByRole("alert"))
            .toHaveTextContent("It may have been deleted.");
        expect(within(table()).queryByText(login.title)).toBeNull();
    });

    it("keeps the data loaded for the form when an older answer arrives", async () => {
        let answer = () => {};
        const answered = new Promise<void>((resolve) => { answer = resolve; });
        let detailRequests = 0;
        await openDrawer();
        await within(drawer(login.id)).findByText(login.title);
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () => HttpResponse.json([pipeline])),
            http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), async () => {
                // the first one is from the refresh, the second one from Edit
                if (++detailRequests > 1) return HttpResponse.json(login);
                await answered;
                return HttpResponse.json({ ...login, title: "Older answer" });
            })
        );
        fireEvent.click(screen.getByRole("button", { name: "Refresh tickets" }));
        await waitFor(() => expect(detailRequests).toBe(1));
        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));
        await screen.findByRole("complementary", { name: "Edit Ticket #1" });

        answer();
        // the button is enabled again once the answer was read
        await waitFor(() => expect(screen.getByRole("button", { name: "Refresh tickets" })).toBeEnabled());
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(within(drawer(login.id)).getByText(login.title)).toBeVisible();
    });

    describe("editing", () => {
        const editing = () => screen.getByRole("complementary", { name: "Edit Ticket #1" });
        const title = () => within(editing()).getByRole("textbox", { name: "Title *" });
        const type = (text: string) => fireEvent.change(title(), { target: { value: text } });
        const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
        const question = () => screen.queryByRole("dialog", { name: "Discard changes?" });

        async function openEdit() {
            const router = await openDrawer();
            click("Edit Ticket");
            await screen.findByRole("complementary", { name: "Edit Ticket #1" });
            return router;
        }

        // Answers the PATCH only when told to
        function holdSave() {
            let answer = () => {};
            const answered = new Promise<void>((resolve) => { answer = resolve; });
            server.use(http.patch(API_ENDPOINTS.TICKET_DETAIL(login.id), async () => {
                await answered;
                return HttpResponse.json({ ...login, title: "SSO login" });
            }));
            return () => answer();
        }

        it("shows the form with the backlog fields, and the status and assignees read-only", async () => {
            server.use(http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), () =>
                HttpResponse.json({
                    ...login,
                    assignee_names: ["Ana Horvat"],
                    parent: 77,
                    parent_title: "Archived epic",
                    parent_type: "EPIC",
                })
            ));
            await openEdit();

            expect(screen.queryByRole("dialog")).toBeNull();
            expect(fieldLabels(editing())).toEqual([
                "Title", "Type", "Priority", "Status", "Estimate Points", "Parent",
                "Description", "Sprint", "Assigned Sprint", "Assigned Teams", "Assignees",
            ]);
            const status = within(editing()).getByLabelText("Status");
            expect(status).toHaveValue("To Do");
            expect(status).toBeDisabled();
            expect(status.parentElement).toHaveAttribute("title", "Editable only in Team Boards");
            expect(within(editing()).getByText("Ana Horvat")).toBeVisible();
            expect(within(editing()).queryByRole("button", { name: /assignee|Ana/ })).toBeNull();
            // not in the list of the page
            expect(within(editing()).getByLabelText("Parent"))
                .toHaveDisplayValue("(#77 - Epic) Archived epic");
            // Cancel and Save stay out of the part that scrolls
            const save = within(editing()).getByRole("button", { name: "Save Changes" });
            expect(save.closest("footer")?.parentElement).toBe(save.closest("form"));
        });

        it("saves, goes back to the details and updates the table, without loading the ticket again", async () => {
            await openEdit();
            const fetchSpy = vi.spyOn(globalThis, "fetch");
            const saved = { ...login, title: "SSO login" };
            let payload: unknown;
            server.use(
                http.patch(API_ENDPOINTS.TICKET_DETAIL(login.id), async ({ request }) => {
                    payload = await request.json();
                    return HttpResponse.json(saved);
                }),
                http.get(API_ENDPOINTS.TICKETS, () => HttpResponse.json([saved, pipeline]))
            );
            type("SSO login");
            click("Save Changes");

            expect(await screen.findByText("Ticket updated successfully!")).toBeVisible();
            expect(within(drawer(login.id)).getByText("SSO login")).toBeVisible();
            expect(row("SSO login")).toHaveAttribute("aria-current", "true");
            expect(question()).toBeNull();
            expect(payload).toMatchObject({ title: "SSO login" });
            expect(payload).not.toHaveProperty("status");
            const urls = fetchSpy.mock.calls
                .filter(([, options]) => options?.method !== "PATCH").map(([url]) => url);
            expect(urls).not.toContain(API_ENDPOINTS.TICKET_DETAIL(login.id));
            expect(urls).toContain(`${API_ENDPOINTS.TICKETS}?done=false`);

            // saved: nothing left to lose
            pressEscape();
            expectClosed();
        });

        it("ignores a refresh that started before the save and arrives later", async () => {
            const saved = { ...login, title: "SSO login" };
            let answerOld = () => {};
            const oldAnswer = new Promise<void>((resolve) => { answerOld = resolve; });
            let isFirst = true;
            await openDrawer();
            server.use(
                http.get(API_ENDPOINTS.TICKETS, async () => {
                    if (!isFirst) return HttpResponse.json([saved, pipeline]);
                    isFirst = false;
                    await oldAnswer;
                    return HttpResponse.json([login, pipeline]);
                }),
                http.patch(API_ENDPOINTS.TICKET_DETAIL(login.id), () => HttpResponse.json(saved))
            );
            click("Refresh tickets");
            await waitFor(() => expect(isFirst).toBe(false));
            click("Edit Ticket");
            await screen.findByRole("complementary", { name: "Edit Ticket #1" });
            type("SSO login");
            click("Save Changes");
            await screen.findByText("Ticket updated successfully!");

            answerOld();
            // the button is enabled again once the old answer was read
            await waitFor(() => expect(screen.getByRole("button", { name: "Refresh tickets" })).toBeEnabled());
            expect(within(drawer(login.id)).getByText("SSO login")).toBeVisible();
            expect(row("SSO login")).toBeVisible();
        });

        it("keeps the form, the changes and the warning when the save fails", async () => {
            await openEdit();
            server.use(http.patch(API_ENDPOINTS.TICKET_DETAIL(login.id), () =>
                HttpResponse.json({ detail: "Unable to save." }, { status: 500 })
            ));
            type("SSO login");
            click("Save Changes");

            expect(await within(editing()).findByRole("alert")).toHaveTextContent("Unable to save.");
            expect(title()).toHaveValue("SSO login");
            expect(row(login.title)).toBeVisible();
            click("Cancel");
            expect(question()).toBeVisible();
        });

        it("can't be closed while it saves", async () => {
            await openEdit();
            const answer = holdSave();
            type("SSO login");
            click("Save Changes");
            pressEscape();
            click("Cancel");
            expect(editing()).toBeVisible();
            expect(question()).toBeNull();

            answer();
            expect(await screen.findByText("Ticket updated successfully!")).toBeVisible();
            expect(within(drawer(login.id)).getByText("SSO login")).toBeVisible();
        });

        // Every way to leave the form, and what is there afterwards
        const showsDetails = async () => expect(drawer(login.id)).toBeVisible();
        const isClosed = async () => {
            await screen.findByText(login.title);
            expectClosed();
        };
        const showsPage = (name: string) => async () => {
            expect(await screen.findByRole("heading", { name })).toBeVisible();
        };
        const waysToLeave: [string, () => void, () => Promise<unknown>][] = [
            ["Cancel", () => click("Cancel"), showsDetails],
            ["Esc", pressEscape, isClosed],
            ["the hide button", () => click("Hide ticket details"), isClosed],
            ["another row", () => void fireEvent.click(row(pipeline.title)),
                async () => expect(drawer(pipeline.id)).toBeVisible()],
            ["Archive", () => click("Archive"), isClosed],
            ["a link of the menu", () => void fireEvent.click(screen.getByRole("link", { name: "Teams" })),
                showsPage("Teams")],
            ["Log out", () => click("Log out"), showsPage("Welcome back")],
        ];

        // One that closes the drawer and one that changes page: the others work the same
        const [, escape, , , , menuLink] = waysToLeave;
        it.each([escape, menuLink])("leaves at once with %s when nothing changed", async (_, leave, expectLeft) => {
            await openEdit();
            // typed and undone: nothing to lose
            type("Something else");
            type(login.title);
            leave();
            expect(question()).toBeNull();
            await expectLeft();
        });

        it.each(waysToLeave)("asks before leaving with %s when something changed", async (_, leave, expectLeft) => {
            await openEdit();
            type("Something else");
            leave();
            fireEvent.click(within(await screen.findByRole("dialog", { name: "Discard changes?" }))
                .getByRole("button", { name: "Keep Editing" }));
            expect(question()).toBeNull();
            expect(title()).toHaveValue("Something else");

            leave();
            fireEvent.click(within(await screen.findByRole("dialog", { name: "Discard changes?" }))
                .getByRole("button", { name: "Discard Changes" }));
            await expectLeft();
            expect(question()).toBeNull();
            expect(screen.queryByDisplayValue("Something else")).toBeNull();
        });

        it("keeps editing when Esc is pressed in the question", async () => {
            await openEdit();
            type("Something else");
            pressEscape();
            expect(question()).toBeVisible();
            expect(screen.getByRole("button", { name: "Keep Editing" })).toHaveFocus();
            pressEscape();
            expect(question()).toBeNull();
            expect(title()).toHaveValue("Something else");
        });

        it("makes the browser ask before a reload only when something changed", async () => {
            const reload = () => {
                const event = new Event("beforeunload", { cancelable: true });
                window.dispatchEvent(event);
                return event.defaultPrevented;
            };
            await openEdit();
            expect(reload()).toBe(false);
            type("Something else");
            expect(reload()).toBe(true);
            type(login.title);
            expect(reload()).toBe(false);
        });

        it("lets Esc close the sprint list first, and then the sprint warning", async () => {
            server.use(
                http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json(sprintFixtures)),
                // team 1 is in no sprint
                http.get(API_ENDPOINTS.TEAMS, ({ request }) => HttpResponse.json(
                    new URL(request.url).searchParams.has("sprint")
                        ? []
                        : [{ id: 1, name: "Platform", description: "", is_active: true }]
                ))
            );
            await openEdit();
            const select = within(editing()).getByRole("combobox", { name: "Assigned Sprint" });
            await waitFor(() => expect(select).toBeEnabled());
            fireEvent.click(select);
            pressEscape();
            expect(select).toHaveAttribute("aria-expanded", "false");
            expect(editing()).toBeVisible();

            fireEvent.click(select);
            fireEvent.click(screen.getByRole("option", { name: /^Sprint 6/ }));
            const warning = await screen.findByRole("dialog", { name: "Change sprint?" });
            pressEscape();
            expect(warning).not.toBeInTheDocument();
            expect(question()).toBeNull();
            expect(editing()).toBeVisible();
            await waitFor(() => expect(select).toHaveTextContent("No sprint"));
        });
    });
});
