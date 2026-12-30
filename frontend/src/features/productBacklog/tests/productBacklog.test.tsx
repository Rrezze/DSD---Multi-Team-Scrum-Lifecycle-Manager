
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { delay, http, HttpResponse } from "msw";

import { AuthProvider } from "../../authentication/authContext";
import { saveSessionUser } from "../../authentication/authenticationSession";
import { loginUser } from "../../authentication/tests/authentication.fixtures";
import ProductBacklog from "../productBacklog";
import { reorderBacklogTicketsToDropIndex } from "../productBacklogUtils";
import ViewTicket from "../../../components/ticketDetails/viewTicket";
import viewTicketStyles from "../../../components/ticketDetails/viewTicket.module.css";
import EditTicket from "../../../components/ticketEdit/editTicket";
import editTicketStyles from "../../../components/ticketEdit/editTicket.module.css";
import modalStyles from "../../../components/modal/Modal.module.css";
import buttonStyles from "../../../components/button/Button.module.css";
import { server } from "../../../tests/mocks/server";
import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { sprintFixtures } from "../../sprintPlanning/tests/sprintPlanning.fixtures";
import { teamOne, teamTwo } from "../../teams/tests/teams.fixtures";
import { backlogTickets } from "./productBacklog.fixtures";

describe("reorderBacklogTicketsToDropIndex", () => {
    it("moves a ticket below the row the pointer was over when dragging down", () => {
        const tickets = [{ id: 1 }, { id: 2 }, { id: 3 }];

        expect(reorderBacklogTicketsToDropIndex(tickets, 0, 2)).toEqual({
            tickets: [{ id: 2 }, { id: 3 }, { id: 1 }],
            placement: "after",
        });
    });

    it("moves a ticket above the row the pointer was over when dragging up", () => {
        const tickets = [{ id: 1 }, { id: 2 }, { id: 3 }];

        expect(reorderBacklogTicketsToDropIndex(tickets, 2, 0)).toEqual({
            tickets: [{ id: 3 }, { id: 1 }, { id: 2 }],
            placement: "before",
        });
    });

    it("does not reorder when the drop target is the active ticket", () => {
        const tickets = [{ id: 1 }, { id: 2 }, { id: 3 }];

        expect(reorderBacklogTicketsToDropIndex(tickets, 1, 1)).toBeNull();
    });
});

describe("ProductBacklog", () => {

    beforeEach(() => {
        saveSessionUser({ ...loginUser, role: "ENGINEERING_MANAGER" });
        server.resetHandlers();
        server.use(
            http.get(API_ENDPOINTS.TEAMS, () => {
                return HttpResponse.json([]);
            })
        );

    });

    /**
     * Helper: Opens the Create Ticket modal.
     */
    const openModal = () => {
        fireEvent.click(
            screen.getByRole("button", { name: "+ Create Ticket" })
        );
    };

    /**
     * Helper: Fills the ticket form with valid information.
     */
    const fillValidForm = () => {
        fireEvent.change(screen.getByLabelText(/^Title/), {
            target: { value: "Implement login" },
        });

        fireEvent.change(screen.getByLabelText(/^Description$/i), {
            target: { value: "Implement user authentication" },
        });

        fireEvent.change(screen.getByLabelText("Estimate Points"), {
            target: { value: "5" },
        });

        fireEvent.change(
            within(screen.getByRole("dialog")).getByLabelText(/^Priority/),
            { target: { value: "HIGH" } }
        );

    };

    // The field names of the open window, from top to bottom
    const fieldLabels = () =>
        Array.from(screen.getByRole("dialog").querySelectorAll("label, summary"))
            .map((label) => label.textContent?.replace("*", "").trim());

    describe("Shared ticket components", () => {
        it("shows every field in the agreed order in View Ticket", () => {
            render(
                <ViewTicket
                    ticket={{
                        ...backlogTickets[0],
                        type: "BUG",
                        status: "DONE",
                        sprint: null,
                        assignee_names: ["Ana Horvat"],
                    }}
                    teams={[]}
                    showPriority
                    onClose={() => { }}
                    onEdit={() => { }}
                />
            );

            expect(fieldLabels()).toEqual([
                "Title", "Type", "Found in Version", "Priority", "Estimate Points",
                "Status", "Done in Version", "Parent", "Description", "Sprint",
                "Assigned Sprint", "Assigned Teams", "Assignees",
            ]);
            // next to a version, the field takes half of the row
            for (const name of ["Type", "Status"]) {
                expect(screen.getByText(name).parentElement)
                    .not.toHaveClass(viewTicketStyles.fullWidth);
            }
        });

        it("shows the names of the parent, the status and the assignees in View Ticket", () => {
            const ticket = {
                ...backlogTickets[0],
                type: "TASK" as const,
                status: "IN_QA",
                parent: 14,
                parent_type: "STORY" as const,
                parent_title: "Edit my profile",
            };
            const view = (assignee_names: string[]) => (
                <ViewTicket
                    ticket={{ ...ticket, assignee_names }}
                    teams={[]}
                    onClose={() => { }}
                    onEdit={() => { }}
                />
            );
            const { rerender } = render(view(["Ana Horvat"]));

            expect(screen.getByText("(#14 - Story) Edit my profile")).toBeVisible();
            expect(screen.getByText("In QA")).toBeVisible();
            expect(screen.getByText("Ana Horvat")).toBeVisible();

            rerender(view([]));
            expect(screen.getByText("Unassigned")).toBeVisible();
        });

        it("leaves no gaps in View Ticket when optional fields are missing", () => {
            render(
                <ViewTicket
                    ticket={{ ...backlogTickets[0], type: "EPIC", parent: null, sprint: undefined }}
                    teams={[]}
                    showPriority
                    onClose={() => { }}
                    onEdit={() => { }}
                />
            );

            // an epic can't have a parent
            expect(fieldLabels()).toEqual([
                "Title", "Type", "Priority", "Estimate Points", "Status", "Description",
                "Sprint", "Assigned Teams",
            ]);
            for (const name of ["Type", "Status"]) {
                expect(screen.getByText(name).parentElement)
                    .toHaveClass(viewTicketStyles.fullWidth);
            }
        });

        it("pairs Priority with Estimate and keeps Description full-width", () => {
            render(
                <ViewTicket
                    ticket={backlogTickets[0]}
                    teams={[]}
                    showPriority
                    onClose={() => { }}
                    onEdit={() => { }}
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
            expect(descriptionField).toHaveClass(viewTicketStyles.fullWidth);
            expect(teamsField?.closest("details")).toHaveClass(viewTicketStyles.fullWidth);
        });

        it("reflows fields when Priority and Parent are unavailable", () => {
            const { parent: _parent, ...ticketWithoutParent } = backlogTickets[0];

            render(
                <ViewTicket
                    ticket={ticketWithoutParent}
                    teams={[]}
                    onClose={() => { }}
                    onEdit={() => { }}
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
                <ViewTicket
                    ticket={backlogTickets[0]}
                    teams={[]}
                    onClose={() => { }}
                    onEdit={() => { }}
                />
            );

            expect(screen.queryByText("Priority")).not.toBeInTheDocument();
        });
        
        it("shows the creator and the versions that come with the ticket", () => {
            render(
                <ViewTicket
                    ticket={{
                        ...backlogTickets[0],
                        type: "BUG",
                        status: "DONE",
                        created_by_name: "Ana Horvat",
                        found_in_name: "Winter Release",
                        completed_in_version_name: "Spring Release",
                    }}
                    teams={[]}
                    onClose={() => { }}
                    onEdit={() => { }}
                />
            );

            // No loading: everything is there as soon as the window opens.
            expect(screen.getByText("Created by: Ana Horvat")).toBeVisible();
            expect(screen.getByText("Winter Release")).toBeVisible();
            expect(screen.getByText("Spring Release")).toBeVisible();
        });

        it("shows a dash for a completed ticket without a version", () => {
            render(
                <ViewTicket
                    ticket={{
                        ...backlogTickets[0],
                        status: "DONE",
                        completed_in_version: null,
                    }}
                    teams={[]}
                    onClose={() => { }}
                    onEdit={() => { }}
                />
            );

            const doneVersionField = screen.getByText("Done in Version").parentElement;
            expect(within(doneVersionField as HTMLElement).getByText("-")).toBeVisible();
        });

        it("does not show Done in Version for tickets that are not done", () => {
            render(
                <ViewTicket
                    ticket={{
                        ...backlogTickets[0],
                        completed_in_version: 12,
                    }}
                    teams={[]}
                    onClose={() => { }}
                    onEdit={() => { }}
                />
            );

            expect(screen.queryByText("Done in Version")).not.toBeInTheDocument();
        });

        it("continues rendering tickets when completed_in_version is absent", () => {
            render(
                <ViewTicket
                    ticket={backlogTickets[0]}
                    teams={[]}
                    onClose={() => { }}
                    onEdit={() => { }}
                />
            );

            expect(screen.getByText("Implement login")).toBeVisible();
            expect(screen.queryByText("Done in Version")).not.toBeInTheDocument();
        });

        it("omits priority_level from the shared edit PATCH by default", async () => {
            let receivedPayload: unknown;
            server.use(
                http.patch("/api/tickets/:ticketId/", async ({ request }) => {
                    receivedPayload = await request.json();
                    return HttpResponse.json(backlogTickets[0]);
                })
            );

            render(
                <EditTicket
                    ticket={backlogTickets[0]}
                    tickets={backlogTickets}
                    onClose={() => { }}
                    onSuccess={() => { }}
                />
            );

            expect(
                screen.queryByLabelText(/^Priority/)
            ).not.toBeInTheDocument();
            fireEvent.click(
                await screen.findByRole("button", { name: "Save Changes" })
            );

            await waitFor(() => expect(receivedPayload).toBeDefined());
            expect(receivedPayload).not.toHaveProperty("priority_level");
        });

        it("orders shared EditTicket fields like ViewTicket", () => {
            render(
                <EditTicket
                    ticket={backlogTickets[0]}
                    tickets={backlogTickets}
                    showPriority
                    onClose={() => { }}
                    onSuccess={() => { }}
                />
            );

            const type = screen.getByLabelText("Type *").parentElement;
            expect(screen.getByText("Assigned Teams")).toBeInTheDocument();
            expect(screen.queryByText("Assignees", { exact: true })).not.toBeInTheDocument();
            expect(fieldLabels()).toEqual([
                "Title", "Type", "Priority", "Estimate Points", "Status",
                "Parent", "Description", "Sprint", "Assigned Teams",
            ]);
            expect(type).toHaveClass(editTicketStyles.fullWidth);

            fireEvent.change(screen.getByLabelText("Type *"), { target: { value: "BUG" } });
            expect(fieldLabels().slice(0, 4)).toEqual([
                "Title", "Type", "Found in Version", "Priority",
            ]);
            expect(type).not.toHaveClass(editTicketStyles.fullWidth);
        });

        it("opens and closes the description in View Ticket", () => {
            render(
                <ViewTicket
                    ticket={backlogTickets[0]}
                    teams={[]}
                    onClose={() => { }}
                    onEdit={() => { }}
                />
            );

            const text = screen.getByText(backlogTickets[0].description!);
            expect(text).toBeVisible();
            fireEvent.click(screen.getByText("Description"));
            expect(text).not.toBeVisible();
            fireEvent.click(screen.getByText("Description"));
            expect(text).toBeVisible();
        });

        it("saves the edited description even when it is closed", async () => {
            let receivedPayload: unknown;
            server.use(
                http.patch("/api/tickets/:ticketId/", async ({ request }) => {
                    receivedPayload = await request.json();
                    return HttpResponse.json(backlogTickets[0]);
                })
            );
            render(
                <EditTicket
                    ticket={backlogTickets[0]}
                    tickets={backlogTickets}
                    onClose={() => { }}
                />
            );

            const description = screen.getByLabelText("Description");
            expect(description).toBeVisible();
            fireEvent.change(description, { target: { value: "New description" } });
            fireEvent.click(screen.getByText("Description"));
            expect(description).not.toBeVisible();
            fireEvent.click(await screen.findByRole("button", { name: "Save Changes" }));

            await waitFor(() => expect(receivedPayload).toMatchObject({
                description: "New description",
            }));
        });

        describe("Found in Version in Edit Ticket", () => {
            const version = {
                description: "",
                start_date: "2026-01-01",
                end_date: null,
                created_at: "2026-01-01T00:00:00Z",
            };
            const changeType = (type: string) =>
                fireEvent.change(screen.getByLabelText("Type *"), {
                    target: { value: type },
                });

            beforeEach(() => {
                server.use(
                    http.get(API_ENDPOINTS.VERSIONS, () =>
                        HttpResponse.json([
                            { ...version, id: 1, name: "Version 1", is_current: false },
                            { ...version, id: 2, name: "Version 2", is_current: true },
                        ])
                    )
                );
            });

            it("lists only real versions and keeps the bug's own one", async () => {
                render(
                    <EditTicket
                        ticket={{ ...backlogTickets[0], type: "BUG", found_in: 1 }}
                        tickets={backlogTickets}
                        onClose={() => { }}
                    />
                );

                await screen.findByRole("option", { name: "Version 1" });
                const foundIn = screen.getByLabelText("Found in Version");
                expect(
                    within(foundIn).getAllByRole("option").map((option) => option.textContent)
                ).toEqual(["Version 1", "Version 2 (Active)"]);
                expect(foundIn).toHaveDisplayValue("Version 1");

                changeType("TASK");
                changeType("BUG");
                expect(screen.getByLabelText("Found in Version"))
                    .toHaveDisplayValue("Version 1");
            });

            it("selects the active version when a ticket is changed to a bug", async () => {
                let receivedPayload: unknown;
                server.use(
                    http.patch("/api/tickets/:ticketId/", async ({ request }) => {
                        receivedPayload = await request.json();
                        return HttpResponse.json(backlogTickets[0]);
                    })
                );
                render(
                    <EditTicket
                        ticket={backlogTickets[0]}
                        tickets={backlogTickets}
                        onClose={() => { }}
                    />
                );

                changeType("BUG");
                await screen.findByRole("option", { name: "Version 2 (Active)" });
                expect(screen.getByLabelText("Found in Version"))
                    .toHaveDisplayValue("Version 2 (Active)");
                fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

                await waitFor(() => expect(receivedPayload).toMatchObject({
                    type: "BUG",
                    found_in: 2,
                }));
            });
        });
    });

    describe("Ticket sprint", () => {
        // teamOne is in every sprint, teamTwo only in Sprint 5
        const openTicket = async (sprint: number | null, teams = [teamOne.id]) => {
            const ticket = { ...backlogTickets[0], sprint, teams, assignees: [] };
            const patches: Record<string, unknown>[] = [];
            const teamSprints: (string | null)[] = [];
            server.use(
                http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json(sprintFixtures)),
                http.get(API_ENDPOINTS.TICKETS, () => HttpResponse.json([ticket])),
                http.get(API_ENDPOINTS.TICKET_DETAIL(1), () => HttpResponse.json(ticket)),
                http.get(API_ENDPOINTS.TEAMS, ({ request }) => {
                    const sprintId = new URL(request.url).searchParams.get("sprint");
                    teamSprints.push(sprintId);
                    return HttpResponse.json(
                        sprintId === null || sprintId === "5" ? [teamOne, teamTwo] : [teamOne]
                    );
                }),
                http.patch(API_ENDPOINTS.TICKET_DETAIL(1), async ({ request }) => {
                    patches.push(await request.json() as Record<string, unknown>);
                    return HttpResponse.json(ticket);
                })
            );
            // any user can move a ticket (SPR-2)
            saveSessionUser({ ...loginUser, role: "DEVELOPER" });
            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText(ticket.title));
            await screen.findByRole("heading", { name: "View Ticket #1" });
            return { patches, teamSprints };
        };

        const openEdit = async () => {
            fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));
            const select = await screen.findByRole("combobox", { name: "Assigned Sprint" });
            // the select waits for the sprints and the teams
            await screen.findByRole("checkbox", { name: teamOne.name });
            return select;
        };

        const chooseSprint = async (select: HTMLElement, name: RegExp) => {
            await waitFor(() => expect(select).toBeEnabled());
            fireEvent.click(select);
            fireEvent.click(screen.getByRole("option", { name }));
        };

        const save = () =>
            fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

        it.each([
            [5, "Sprint 5"],
            [3, "Sprint 3"],
            [null, "No sprint"],
        ])("shows sprint %s above the teams in View Ticket", async (sprint, name) => {
            await openTicket(sprint);

            const field = screen.getByText("Assigned Sprint").parentElement!;
            expect(await within(field).findByText(name)).toBeVisible();
            const teamsField = screen.getByText("Assigned Teams").parentElement;
            expect(field.nextElementSibling).toBe(teamsField);
            expect(field.closest("details")).toHaveClass(viewTicketStyles.fullWidth);
            expect(teamsField?.closest("details")).toBe(field.closest("details"));
        });

        it("moves a ticket into a sprint and offers only sprints that haven't finished", async () => {
            const { patches, teamSprints } = await openTicket(null);
            const select = await openEdit();
            expect(select).toHaveTextContent("No sprint");
            expect(select.closest("form")).not.toBeNull();
            expect(
                screen.getByText("Assigned Sprint").parentElement?.nextElementSibling
            ).toBe(screen.getByText("Assigned Teams").parentElement);

            await waitFor(() => expect(select).toBeEnabled());
            fireEvent.click(select);
            expect(
                screen.getAllByRole("option")
                    .map((option) => option.textContent)
                    .filter((text) => /sprint/i.test(text ?? ""))
                    .map((text) => text?.match(/^(No sprint|Sprint \d)/)?.[0])
            ).toEqual(["No sprint", "Sprint 5", "Sprint 6", "Sprint 7"]);
            fireEvent.click(screen.getByRole("option", { name: /^Sprint 6/ }));
            await waitFor(() => expect(select).toHaveTextContent("Sprint 6"));
            // the team list follows the selected sprint
            await waitFor(() => expect(teamSprints.at(-1)).toBe("6"));

            save();
            await waitFor(() => expect(patches).toHaveLength(1));
            expect(patches[0]).toHaveProperty("sprint", 6);
        });

        it("saves the sprint and the teams even when their section is closed", async () => {
            const { patches } = await openTicket(null, []);
            const select = await openEdit();
            await chooseSprint(select, /^Sprint 5/);
            await waitFor(() => expect(select).toHaveTextContent("Sprint 5"));
            const team = await screen.findByRole("checkbox", { name: teamOne.name });
            await waitFor(() => expect(team).toBeEnabled());
            fireEvent.click(team);

            fireEvent.click(within(screen.getByRole("dialog", { name: "Edit Ticket" })).getByText("Sprint"));
            expect(select).not.toBeVisible();
            save();

            await waitFor(() => expect(patches).toHaveLength(1));
            expect(patches[0]).toMatchObject({ sprint: 5, teams: [teamOne.id] });
        });

        it("moves a ticket back to the product backlog", async () => {
            const { patches } = await openTicket(5);
            const select = await openEdit();
            expect(select).toHaveTextContent("Sprint 5");

            await chooseSprint(select, /^No sprint$/);
            await waitFor(() => expect(select).toHaveTextContent("No sprint"));
            save();

            await waitFor(() => expect(patches).toHaveLength(1));
            expect(patches[0]).toHaveProperty("sprint", null);
        });

        it("doesn't send the sprint when it wasn't changed", async () => {
            const { patches } = await openTicket(5);
            await openEdit();
            save();

            await waitFor(() => expect(patches).toHaveLength(1));
            expect(patches[0]).not.toHaveProperty("sprint");
        });

        it("doesn't let a ticket leave a finished sprint", async () => {
            await openTicket(3);
            const select = await openEdit();

            expect(select).toBeDisabled();
            expect(select).toHaveTextContent("Sprint 3");
            expect(select).toHaveAccessibleDescription(
                "This sprint has finished, so the ticket can't be moved."
            );
        });

        it("shows the error of the server when the move is refused", async () => {
            await openTicket(null);
            server.use(
                http.patch(API_ENDPOINTS.TICKET_DETAIL(1), () =>
                    HttpResponse.json(
                        { sprint: ["This sprint has already ended."] },
                        { status: 400 }
                    )
                )
            );
            const select = await openEdit();
            await chooseSprint(select, /^Sprint 5/);
            await waitFor(() => expect(select).toHaveTextContent("Sprint 5"));
            save();

            expect(await screen.findByText(/This sprint has already ended\./)).toBeVisible();
            expect(screen.getByRole("combobox", { name: "Assigned Sprint" }))
                .toHaveTextContent("Sprint 5");
        });

        it("removes the teams that aren't in the new sprint, after a warning", async () => {
            const { patches } = await openTicket(5, [teamOne.id, teamTwo.id]);
            const select = await openEdit();
            await chooseSprint(select, /^Sprint 6/);

            const warning = await screen.findByRole("dialog", { name: "Change sprint?" });
            expect(warning).toHaveTextContent("not in Sprint 6");
            expect(within(warning).getAllByRole("listitem").map((item) => item.textContent))
                .toEqual([teamTwo.name]);
            // nothing changes before the confirmation
            expect(select).toHaveTextContent("Sprint 5");
            fireEvent.click(within(warning).getByRole("button", { name: "Change Sprint" }));

            expect(warning).not.toBeInTheDocument();
            await waitFor(() => expect(select).toHaveTextContent("Sprint 6"));
            expect(screen.getByRole("checkbox", { name: teamOne.name })).toBeChecked();
            expect(screen.queryByRole("checkbox", { name: teamTwo.name }))
                .not.toBeInTheDocument();
            save();
            await waitFor(() => expect(patches).toHaveLength(1));
            expect(patches[0]).toMatchObject({ sprint: 6, teams: [teamOne.id] });
        });

        it("keeps the sprint and the teams when the warning is cancelled", async () => {
            const { patches } = await openTicket(5, [teamOne.id, teamTwo.id]);
            const select = await openEdit();
            await chooseSprint(select, /^Sprint 6/);
            const warning = await screen.findByRole("dialog", { name: "Change sprint?" });
            fireEvent.click(within(warning).getByRole("button", { name: "Cancel" }));

            await waitFor(() => expect(select).toBeEnabled());
            expect(select).toHaveTextContent("Sprint 5");
            expect(screen.getByRole("checkbox", { name: teamTwo.name })).toBeChecked();
            save();
            await waitFor(() => expect(patches).toHaveLength(1));
            expect(patches[0]).toHaveProperty("teams", [teamOne.id, teamTwo.id]);
            expect(patches[0]).not.toHaveProperty("sprint");
        });

        it("doesn't warn when every team is in the new sprint, and lists its teams", async () => {
            await openTicket(6);
            const select = await openEdit();
            expect(screen.queryByRole("checkbox", { name: teamTwo.name }))
                .not.toBeInTheDocument();
            await chooseSprint(select, /^No sprint$/);

            // without a sprint, any active team can be picked
            expect(await screen.findByRole("checkbox", { name: teamTwo.name }))
                .not.toBeChecked();
            expect(screen.getByRole("checkbox", { name: teamOne.name })).toBeChecked();
            expect(screen.queryByRole("dialog", { name: "Change sprint?" }))
                .not.toBeInTheDocument();
        });

        it("keeps the sprint when the teams of the new one can't be loaded", async () => {
            await openTicket(5);
            const select = await openEdit();
            server.use(
                http.get(API_ENDPOINTS.TEAMS, () =>
                    HttpResponse.json({ detail: "Teams unavailable" }, { status: 400 })
                )
            );
            await chooseSprint(select, /^Sprint 6/);

            expect(await screen.findByText(/Teams unavailable/)).toBeVisible();
            expect(select).toHaveTextContent("Sprint 5");
            expect(select).toBeEnabled();
        });

        it("disables the select when the sprints can't be loaded", async () => {
            await openTicket(null);
            // reopen the page with a failing sprint list
            cleanup();
            server.use(
                http.get(API_ENDPOINTS.SPRINTS, () =>
                    HttpResponse.json({ detail: "Sprints unavailable" }, { status: 500 })
                )
            );
            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText("Implement login"));
            await screen.findByRole("heading", { name: "View Ticket #1" });

            const select = await openEdit();
            await waitFor(() => expect(select).toHaveAccessibleDescription(/.+/));
            expect(select).toBeDisabled();
        });
    });

    describe("Page rendering", () => {

        it("should render the Product Backlog page", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            expect(
                screen.getByRole("heading", {
                    name: "Product Backlog",
                })
            ).toBeInTheDocument();
        });

        it("should not display the modal initially", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });

    });

    describe("Backlog loading", () => {

        it("should render fetched not done tickets in the backlog table", async () => {
            const doneTicket = {
                ...backlogTickets[0],
                id: 99,
                title: "Already completed ticket",
                status: "DONE",
            };
            let receivedQuery = "";

            server.use(
                http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    const url = new URL(request.url);
                    receivedQuery = url.search;
                    const tickets = [...backlogTickets, doneTicket];

                    return HttpResponse.json(
                        url.searchParams.get("done") === "false"
                            ? tickets.filter((ticket) => ticket.status !== "DONE")
                            : tickets
                    );
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            expect(
                await screen.findByText("Implement login")
            ).toBeInTheDocument();
            expect(receivedQuery).toBe("?done=false");
            expect(
                screen.queryByText("Already completed ticket")
            ).not.toBeInTheDocument();
            expect(
                screen.getByText("Set up CI pipeline")
            ).toBeInTheDocument();
            expect(
                within(screen.getByRole("row", { name: /Implement login/ }))
                    .getByText("High")
            ).toBeInTheDocument();
            expect(
                within(screen.getByRole("row", { name: /Set up CI pipeline/ }))
                    .getByText("Medium")
            ).toBeInTheDocument();
            const table = screen.getByRole("table");
            expect(
                within(table).getAllByRole("columnheader").map((header) => header.textContent)
            ).toEqual([
                "ID",
                "TYPE",
                "TITLE",
                "PRIORITY",
                "PARENT",
                "TEAM",
                "PTS",
                "STATUS",
                "ACTIONS",
            ]);

            const firstTicketRow = screen.getByRole("row", {
                name: /Implement login/,
            });
            const firstTicketCells = within(firstTicketRow).getAllByRole("cell");
            expect(firstTicketCells[2]).toHaveTextContent("Implement login");
            expect(firstTicketCells[3]).toHaveTextContent("High");
            expect(screen.getByText("TODO")).toBeInTheDocument();
            expect(screen.getByText("IN PROGRESS")).toBeInTheDocument();

            fireEvent.click(screen.getByRole("button", { name: "Status" }));
            expect(
                screen.queryByRole("checkbox", { name: "Done" })
            ).not.toBeInTheDocument();
        });

        it("does not fire duplicate GET /tickets requests on initial load without filters", async () => {
            let ticketRequests = 0;
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () => {
                    ticketRequests += 1;
                    return HttpResponse.json(backlogTickets);
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            await screen.findByText("Implement login");
            expect(ticketRequests).toBe(1);
        });

        it("debounces searchTerm by 300ms before fetching filtered tickets", async () => {
            const searchQueries: string[] = [];
            server.use(
                http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    const search = new URL(request.url).searchParams.get("search");
                    if (search) {
                        searchQueries.push(search);
                    }
                    return HttpResponse.json(backlogTickets);
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });
            await screen.findByText("Implement login");

            const searchInput = screen.getByRole("textbox", {
                name: "Search tickets by title or description",
            });

            vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
            try {
                fireEvent.change(searchInput, { target: { value: "I" } });
                fireEvent.change(searchInput, { target: { value: "Im" } });
                fireEvent.change(searchInput, { target: { value: "Imp" } });

                await vi.advanceTimersByTimeAsync(299);
                expect(searchQueries).toEqual([]);

                await vi.advanceTimersByTimeAsync(1);
            } finally {
                vi.useRealTimers();
            }

            await waitFor(() => {
                expect(searchQueries).toEqual(["Imp"]);
            });
        });

        it("renders all ticket rows beyond the initial viewport-sized set", async () => {
            const tickets = Array.from({ length: 20 }, (_, index) => ({
                ...backlogTickets[0],
                id: index + 1,
                title: `Backlog ticket ${index + 1}`,
                priority: index + 1,
            }));
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json(tickets)
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            expect(await screen.findByText("Backlog ticket 20"))
                .toBeInTheDocument();
            expect(screen.getAllByRole("row")).toHaveLength(21);
        });

        it("sends selected priority-level filters and omits the filter for All", async () => {
            const receivedQueries: string[] = [];
            server.use(
                http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    receivedQueries.push(new URL(request.url).search);
                    return HttpResponse.json(backlogTickets);
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });
            await screen.findByText("Implement login");

            fireEvent.click(screen.getByRole("button", { name: "Priority" }));
            for (const [label, expectedQuery] of [
                ["High", "?priority_level=HIGH&done=false"],
                ["Medium", "?priority_level=HIGH%2CMEDIUM&done=false"],
                ["Low", "?priority_level=HIGH%2CMEDIUM%2CLOW&done=false"],
            ] as const) {
                fireEvent.click(screen.getByRole("checkbox", { name: label }));
                await waitFor(() => {
                    expect(receivedQueries).toContain(expectedQuery);
                });
            }

            const allQuery = "?done=false";
            const previousAllQueryCount = receivedQueries.filter(
                (query) => query === allQuery
            ).length;
            fireEvent.click(screen.getByRole("checkbox", { name: "High" }));
            fireEvent.click(screen.getByRole("checkbox", { name: "Medium" }));
            fireEvent.click(screen.getByRole("checkbox", { name: "Low" }));
            await waitFor(() => {
                expect(
                    receivedQueries.filter((query) => query === allQuery)
                ).toHaveLength(previousAllQueryCount + 1);
            });
        });

        it("sends multiple ticket types from the checkbox filter", async () => {
            const receivedQueries: string[] = [];
            server.use(
                http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    receivedQueries.push(new URL(request.url).search);
                    return HttpResponse.json(backlogTickets);
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });
            await screen.findByText("Implement login");

            fireEvent.click(
                screen.getByRole("button", { name: "Ticket Type" })
            );
            fireEvent.click(screen.getByRole("checkbox", { name: "Bug" }));
            fireEvent.click(screen.getByRole("checkbox", { name: "Story" }));

            await waitFor(() => {
                expect(receivedQueries).toContain("?type=BUG%2CSTORY&done=false");
            });
        });

        it("shows unfinished tickets that are planned for a sprint", async () => {
            const plannedTicket = {
                ...backlogTickets[0],
                id: 21,
                title: "Planned but unfinished",
                sprint: 7,
            };
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json([plannedTicket])
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            expect(await screen.findByText("Planned but unfinished"))
                .toBeInTheDocument();
        });

        it("allows reordering when planned tickets are in an unfiltered Product Backlog", async () => {
            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
            const plannedTicket = {
                ...backlogTickets[0],
                id: 21,
                title: "Planned for sprint",
                sprint: 7,
            };
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json([...backlogTickets, plannedTicket])
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            await screen.findByText("Planned for sprint");
            expect(screen.getByRole("button", {
                name: "Drag ticket 21 to reorder",
            })).toBeInTheDocument();
        });

        it("allows reordering when Product Backlog filters are active", async () => {
            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
            server.use(
                http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    const search = new URL(request.url).searchParams.get("search");
                    return HttpResponse.json(
                        search ? [backlogTickets[0]] : backlogTickets
                    );
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.change(
                screen.getByRole("textbox", {
                    name: "Search tickets by title or description",
                }),
                { target: { value: "Implement" } }
            );

            expect(await screen.findByRole("button", {
                name: `Drag ticket ${backlogTickets[0].id} to reorder`,
            })).toBeInTheDocument();
            await waitFor(() => {
                expect(screen.queryByRole("button", {
                    name: `Drag ticket ${backlogTickets[1].id} to reorder`,
                })).not.toBeInTheDocument();
            });
        });

        it("ignores an older ticket request after a newer filter request", async () => {
            server.use(
                http.get(API_ENDPOINTS.TICKETS, async ({ request }) => {
                    const search = new URL(request.url).searchParams.get("search");
                    if (search === "old") {
                        await delay(100);
                        return HttpResponse.json([{
                            ...backlogTickets[0],
                            id: 90,
                            title: "Old result",
                        }]);
                    }
                    if (search === "new") {
                        return HttpResponse.json([{
                            ...backlogTickets[0],
                            id: 91,
                            title: "New result",
                        }]);
                    }
                    return HttpResponse.json(backlogTickets);
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });
            await screen.findByText("Implement login");

            const search = screen.getByRole("textbox", {
                name: "Search tickets by title or description",
            });
            fireEvent.change(search, { target: { value: "old" } });
            fireEvent.change(search, { target: { value: "new" } });

            expect(await screen.findByText("New result")).toBeInTheDocument();
            await delay(150);
            expect(screen.queryByText("Old result")).not.toBeInTheDocument();
        });

        it("truncates long titles in the backlog table but keeps the full title in details", async () => {
            const fullTitle = "A".repeat(80);
            const visibleTitle = `${"A".repeat(40)}...`;
            const longTicket = {
                ...backlogTickets[0],
                title: fullTitle,
            };
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json([longTicket])
                ),
                http.get(
                    API_ENDPOINTS.TICKET_DETAIL(backlogTickets[0].id),
                    () => HttpResponse.json(longTicket)
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            const titleCell = await screen.findByText(visibleTitle);
            expect(titleCell.textContent).toHaveLength(43);
            expect(titleCell).toHaveAttribute("title", fullTitle);
            expect(titleCell).toHaveAttribute("aria-label", fullTitle);

            fireEvent.click(titleCell);
            await screen.findByRole("heading", { name: "View Ticket #1" });
            expect(screen.getByRole("dialog")).toHaveTextContent(fullTitle);
        });

        it("truncates the combined team names in the backlog table to 40 characters", async () => {
            const firstTeamName = "T".repeat(60);
            const secondTeamName = "L".repeat(60);
            const fullTeamNames = `${firstTeamName}, ${secondTeamName}`;
            const visibleTeamNames = `${"T".repeat(40)}...`;
            const ticket = { ...backlogTickets[0], teams: [1, 2] };
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json([ticket])
                ),
                http.get(API_ENDPOINTS.TEAMS, () =>
                    HttpResponse.json([
                        {
                            id: 1,
                            name: firstTeamName,
                            description: "",
                            is_active: true,
                        },
                        {
                            id: 2,
                            name: secondTeamName,
                            description: "",
                            is_active: true,
                        },
                    ])
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            const teamNames = await screen.findByText(visibleTeamNames);
            expect(teamNames).toHaveAttribute("title", fullTeamNames);
            expect(teamNames).toHaveAttribute("aria-label", fullTeamNames);
        });

        it("truncates long parent names in the backlog table", async () => {
            const fullParentTitle = "P".repeat(80);
            const visibleParentTitle = `#1 — ${"P".repeat(40)}...`;
            const parentTicket = {
                ...backlogTickets[0],
                title: fullParentTitle,
            };
            const childTicket = {
                ...backlogTickets[1],
                parent: parentTicket.id,
            };
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json([parentTicket, childTicket])
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            const parentCell = await screen.findByText(visibleParentTitle);
            expect(parentCell).toHaveAttribute("title", fullParentTitle);
            expect(parentCell).toHaveAttribute(
                "aria-label",
                `1 — ${fullParentTitle}`
            );
        });

        it("truncates long parent ticket options without changing their ID", async () => {
            const fullParentTitle = "E".repeat(80);
            const parentTicket = {
                ...backlogTickets[0],
                type: "EPIC" as const,
                title: fullParentTitle,
            };
            const ticketToEdit = {
                ...backlogTickets[1],
                parent: null,
            };
            const prefix = `(#${parentTicket.id} - Epic) `;
            const expectedLabel =
                `${prefix}${"E".repeat(60 - Array.from(prefix).length - 3)}...`;

            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json([parentTicket, ticketToEdit])
                )
            );

            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText(ticketToEdit.title));
            fireEvent.click(
                await screen.findByRole("button", { name: "Edit Ticket" })
            );

            const parentField = await screen.findByLabelText("Parent");
            const parentOption = parentField.querySelector(
                `option[value="${parentTicket.id}"]`
            );
            if (!(parentOption instanceof HTMLOptionElement)) {
                throw new Error("Expected the parent ticket option to exist.");
            }
            expect(parentOption).toHaveTextContent(expectedLabel);
            expect(parentOption.textContent).toHaveLength(60);
            expect(parentOption).toHaveAttribute("value", String(parentTicket.id));
            expect(parentOption).toHaveAttribute(
                "aria-label",
                `${prefix}${fullParentTitle}`
            );
        });

        it("should display an empty state when the backlog has no tickets", async () => {
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () => {
                    return HttpResponse.json([], { status: 200 });
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            expect(
                await screen.findByText(
                    "No tickets found in the product backlog."
                )
            ).toBeInTheDocument();
        });

        it("should allow retrying after a fetch failure", async () => {
            let requestCount = 0;

            server.use(
                http.get(API_ENDPOINTS.TICKETS, () => {
                    requestCount += 1;

                    if (requestCount === 1) {
                        return HttpResponse.json(
                            { detail: "Unable to load tickets." },
                            { status: 500 }
                        );
                    }

                    return HttpResponse.json(backlogTickets, {
                        status: 200,
                    });
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            expect(await screen.findByRole("alert")).toHaveTextContent(
                "Unable to load tickets.");

            fireEvent.click(screen.getByRole("button", { name: "Retry" }));

            expect(
                await screen.findByText("Implement login")
            ).toBeInTheDocument();
            expect(requestCount).toBe(2);
        });

        it("allows retrying when parent-ticket information fails", async () => {
            let requestCount = 0;
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () => {
                    requestCount += 1;
                    if (requestCount === 1) {
                        return HttpResponse.json(
                            { detail: "Unable to load parent tickets." },
                            { status: 500 }
                        );
                    }
                    return HttpResponse.json(backlogTickets);
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            expect(await screen.findByRole("alert")).toHaveTextContent(
                "Unable to load parent tickets."
            );
            fireEvent.click(screen.getByRole("button", { name: "Retry" }));

            expect(
                await screen.findByText("Implement login")
            ).toBeInTheDocument();
            await waitFor(() => expect(requestCount).toBe(2));
        });

        it("should align ticket and team fetch errors in the same section", async () => {
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json(
                        { detail: "Unable to load tickets." },
                        { status: 500 }
                    )
                ),
                http.get(API_ENDPOINTS.TEAMS, () =>
                    HttpResponse.json(
                        { detail: "Unable to load teams." },
                        { status: 500 }
                    )
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(2));
            const alerts = screen.getAllByRole("alert");

            expect(alerts[0]?.parentElement).toBe(alerts[1]?.parentElement);
            expect(screen.getByRole("button", { name: "Retry" })).toBeVisible();
        });

    });

    describe("Backlog table reordering", () => {
        beforeEach(() => {
            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
        });

        it("falls back to #id when a ticket parent is missing from parentTickets", async () => {
            const orphanChildTicket = {
                ...backlogTickets[1],
                parent: 999,
            };
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json([backlogTickets[0], orphanChildTicket])
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            expect(await screen.findByText("#999")).toBeInTheDocument();
        });
    });

    describe("Ticket creation", () => {

        it("should send the correct ticket payload", async () => {
            let receivedPayload: unknown;

            server.use(
                http.post("/api/tickets/", async ({ request }) => {
                    receivedPayload = await request.json();

                    return HttpResponse.json(
                        { id: 1, title: "Implement login" },
                        { status: 201 }
                    );
                })
            );
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();
            fillValidForm();

            fireEvent.click(
                screen.getByRole("button", { name: "Create ticket" })
            );

            await waitFor(() => {
                expect(receivedPayload).toEqual({
                    type: "STORY",
                    title: "Implement login",
                    description: "Implement user authentication",
                    estimate_points: 5,
                    parent: null,
                    priority_level: "HIGH",
                });
            });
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
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();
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

        it.each(["HIGH", "MEDIUM", "LOW"] as const)(
            "sends the selected %s priority in the create request",
            async (priorityLevel) => {
                let receivedPayload: unknown;
                server.use(
                    http.post("/api/tickets/", async ({ request }) => {
                        receivedPayload = await request.json();
                        return HttpResponse.json(
                            { id: 1, title: "Implement login" },
                            { status: 201 }
                        );
                    })
                );
                render(<ProductBacklog />, { wrapper: AuthProvider });

                openModal();
                fireEvent.change(screen.getByLabelText(/^Title/), {
                    target: { value: "Implement login" },
                });
                fireEvent.change(
                    within(screen.getByRole("dialog")).getByLabelText(/^Priority/),
                    { target: { value: priorityLevel } }
                );
                fireEvent.click(
                    screen.getByRole("button", { name: "Create ticket" })
                );

                await waitFor(() => {
                    expect(receivedPayload).toMatchObject({
                        title: "Implement login",
                        priority_level: priorityLevel,
                    });
                });
            }
        );

        it("creates a ticket with only a type, title and priority", async () => {
            let receivedPayload: unknown;

            server.use(
                http.post("/api/tickets/", async ({ request }) => {
                    receivedPayload = await request.json();
                    return HttpResponse.json(
                        { id: 1, title: "Implement login" },
                        { status: 201 }
                    );
                })
            );
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();
            fireEvent.change(within(screen.getByRole("dialog")).getByLabelText("Type *"), {
                target: { value: "BUG" },
            });
            fireEvent.change(within(screen.getByRole("dialog")).getByLabelText(/^Priority/), {
                target: { value: "HIGH" },
            });
            fireEvent.change(screen.getByLabelText(/^Title/), {
                target: { value: "Implement login" },
            });
            fireEvent.click(
                screen.getByRole("button", { name: "Create ticket" })
            );

            await waitFor(() => {
                expect(receivedPayload).toMatchObject({
                    type: "BUG",
                    title: "Implement login",
                    parent: null,
                });
            });
            expect(receivedPayload).not.toHaveProperty("estimate_points");
            expect(receivedPayload).toHaveProperty("priority_level", "HIGH");
        });

        it("sends the selected version when creating a bug", async () => {
            let receivedPayload: unknown;
            const version = {
                start_date: "2026-01-01",
                end_date: null,
                description: "",
                created_at: "2026-01-01T00:00:00Z",
            };

            server.use(
                http.get(API_ENDPOINTS.VERSIONS, () =>
                    HttpResponse.json([
                        { ...version, id: 1, name: "Version 1", is_current: true },
                        { ...version, id: 2, name: "Version 2", is_current: false },
                    ])
                ),
                http.post("/api/tickets/", async ({ request }) => {
                    receivedPayload = await request.json();
                    return HttpResponse.json(
                        { id: 1, title: "Implement login" },
                        { status: 201 }
                    );
                })
            );
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();
            fillValidForm();
            const dialog = within(screen.getByRole("dialog"));
            fireEvent.change(dialog.getByLabelText("Type *"), {
                target: { value: "BUG" },
            });
            const foundIn = dialog.getByLabelText("Found in Version");
            // The versions are only loaded after Bug is selected.
            await within(foundIn).findByRole("option", { name: "Version 2" });
            fireEvent.change(foundIn, { target: { value: "2" } });
            fireEvent.click(
                screen.getByRole("button", { name: "Create ticket" })
            );

            await waitFor(() => {
                expect(receivedPayload).toMatchObject({
                    type: "BUG",
                    found_in: 2,
                });
            });
        });

        it.each([
            ["preselects the active version, listed once, for a new bug", true],
            ["creates a bug without a version when the versions can't be loaded", false],
        ])("%s", async (_name, versionsLoad) => {
            let receivedPayload: unknown;
            const version = {
                start_date: "2026-01-01",
                end_date: null,
                description: "",
                created_at: "2026-01-01T00:00:00Z",
            };
            server.use(
                http.get(API_ENDPOINTS.VERSIONS, () => versionsLoad
                    ? HttpResponse.json([
                        { ...version, id: 1, name: "Version 1", is_current: false },
                        { ...version, id: 2, name: "Version 2", is_current: true },
                    ])
                    : HttpResponse.json({ detail: "Error" }, { status: 500 })
                ),
                http.post("/api/tickets/", async ({ request }) => {
                    receivedPayload = await request.json();
                    return HttpResponse.json(
                        { id: 1, title: "Implement login" },
                        { status: 201 }
                    );
                })
            );
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();
            fillValidForm();
            const dialog = within(screen.getByRole("dialog"));
            fireEvent.change(dialog.getByLabelText("Type *"), {
                target: { value: "BUG" },
            });
            const foundIn = dialog.getByLabelText("Found in Version");
            await waitFor(() => expect(foundIn).toBeEnabled());
            expect(
                within(foundIn).getAllByRole("option").map((option) => option.textContent)
            ).toEqual(versionsLoad ? ["Version 1", "Version 2 (Active)"] : ["Versions unavailable"]);
            expect(foundIn).toHaveDisplayValue(
                versionsLoad ? "Version 2 (Active)" : "Versions unavailable"
            );
            fireEvent.click(screen.getByRole("button", { name: "Create ticket" }));

            await waitFor(() => expect(receivedPayload).toMatchObject({ type: "BUG" }));
            if (versionsLoad) {
                expect(receivedPayload).toHaveProperty("found_in", 2);
            } else {
                expect(receivedPayload).not.toHaveProperty("found_in");
            }
        });

        it("should display a success notification after successful creation", async () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();
            fillValidForm();

            fireEvent.click(
                screen.getByRole("button", { name: "Create ticket" })
            );

            expect(
                await screen.findByText("Ticket created successfully!")
            ).toBeInTheDocument();

            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });

        it("should reset the form after successful creation", async () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();
            fillValidForm();

            fireEvent.click(
                screen.getByRole("button", { name: "Create ticket" })
            );

            await screen.findByText("Ticket created successfully!");

            openModal();

            expect(
                screen.getByLabelText(/^Title/)
            ).toHaveValue("");
        });

    });

    describe("Ticket deletion", () => {
        beforeEach(() => {
            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
        });

        it("confirms the selected row and allows cancellation without deleting", async () => {
            let requests = 0;
            server.use(http.delete(API_ENDPOINTS.TICKET_DETAIL(2), () => {
                requests++;
                return new HttpResponse(null, { status: 204 });
            }));
            render(<ProductBacklog />, { wrapper: AuthProvider });
            const buttons = await screen.findAllByRole("button", { name: /Delete ticket #/ });
            expect(buttons).toHaveLength(backlogTickets.length);
            fireEvent.click(buttons[1]);
            const dialog = screen.getByRole("dialog", { name: "Delete ticket" });
            expect(screen.getAllByRole("dialog")).toHaveLength(1);
            expect(dialog).toHaveTextContent(backlogTickets[1].title);
            expect(dialog).toHaveTextContent("all child tickets");
            fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
            expect(screen.queryByRole("dialog")).toBeNull();
            expect(buttons[1]).toBeVisible();
            expect(requests).toBe(0);
        });

        it("refreshes the backlog and parent options after deleting the selected ticket", async () => {
            let deleted = false;
            let refreshes = 0;
            server.use(
                http.delete(API_ENDPOINTS.TICKET_DETAIL(2), () => {
                    deleted = true;
                    return new HttpResponse(null, { status: 204 });
                }),
                http.get(API_ENDPOINTS.TICKETS, () => {
                    if (deleted) refreshes++;
                    return HttpResponse.json(deleted ? [backlogTickets[0]] : backlogTickets);
                })
            );
            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByRole("button", { name: "Delete ticket #2" }));
            expect(deleted).toBe(false);
            fireEvent.click(screen.getByRole("button", { name: "Delete ticket" }));
            expect(await screen.findByText("Ticket deleted successfully!")).toBeVisible();
            await waitFor(() => expect(refreshes).toBe(1));
            expect(await screen.findByText(backlogTickets[0].title)).toBeVisible();
            expect(screen.queryByText(backlogTickets[1].title)).toBeNull();
            expect(screen.queryByRole("dialog")).toBeNull();
        });

        it("keeps the confirmation open after a failed request and allows retry", async () => {
            server.use(http.delete(API_ENDPOINTS.TICKET_DETAIL(1), () =>
                HttpResponse.json({ detail: "Cannot delete this ticket." }, { status: 403 }),
                { once: true }
            ));
            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByRole("button", { name: "Delete ticket #1" }));
            const confirm = screen.getByRole("button", { name: "Delete ticket" });
            fireEvent.click(confirm);
            expect(await screen.findByRole("alert")).toHaveTextContent("Cannot delete this ticket.");
            expect(confirm).toBeEnabled();
            fireEvent.click(confirm);
            expect(await screen.findByText("Ticket deleted successfully!")).toBeVisible();
        });
    });

    describe("Ticket details", () => {

        it("opens the ticket right away and refreshes it without a loading overlay", async () => {
            server.use(
                http.get(
                    API_ENDPOINTS.TICKET_DETAIL(backlogTickets[0].id),
                    async () => {
                        await delay(600);
                        return HttpResponse.json({
                            ...backlogTickets[0],
                            title: "Fresh title",
                        });
                    }
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText("Implement login"));

            const dialog = screen.getByRole("dialog");
            expect(dialog).toBeInTheDocument();
            await delay(500);
            expect(screen.queryByText("Loading ticket details...")).not.toBeInTheDocument();
            expect(await within(dialog).findByText("Fresh title")).toBeInTheDocument();
        });

        it("displays an error message when loading ticket details fails", async () => {
            server.use(
                http.get(
                    API_ENDPOINTS.TICKET_DETAIL(backlogTickets[0].id),
                    () =>
                        HttpResponse.json(
                            { detail: "Unable to load ticket details." },
                            { status: 500 }
                        )
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText("Implement login"));

            expect(await screen.findByRole("alert")).toHaveTextContent(
                "Unable to load ticket details."
            );
        });

        it("ignores a stale ticket detail response when another ticket is opened right after", async () => {
            server.use(
                http.get(
                    API_ENDPOINTS.TICKET_DETAIL(backlogTickets[0].id),
                    async () => {
                        await delay(100);
                        return HttpResponse.json({
                            ...backlogTickets[0],
                            description: "Stale first ticket description",
                        });
                    }
                ),
                http.get(
                    API_ENDPOINTS.TICKET_DETAIL(backlogTickets[1].id),
                    () =>
                        HttpResponse.json({
                            ...backlogTickets[1],
                            description: "Fresh second ticket description",
                        })
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText("Implement login"));
            fireEvent.click(screen.getByText("Set up CI pipeline"));

            await screen.findByRole("heading", { name: "View Ticket #2" });
            expect(
                await screen.findByText("Fresh second ticket description")
            ).toBeInTheDocument();

            await delay(120);
            expect(
                screen.queryByText("Stale first ticket description")
            ).not.toBeInTheDocument();
        });

        it("fetches ticket details when opening view and edit", async () => {
            let detailRequestCount = 0;
            let teamsRequestCount = 0;
            server.use(
                http.get(
                    API_ENDPOINTS.TICKET_DETAIL(backlogTickets[0].id),
                    () => {
                        detailRequestCount += 1;
                        return HttpResponse.json(backlogTickets[0]);
                    }
                ),
                http.get(API_ENDPOINTS.TEAMS, () => {
                    teamsRequestCount += 1;
                    return HttpResponse.json([]);
                })
            );

            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
            render(<ProductBacklog />, { wrapper: AuthProvider });

            fireEvent.click(await screen.findByText("Implement login"));
            await waitFor(() => expect(detailRequestCount).toBe(1));
            expect(teamsRequestCount).toBe(1);

            fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));
            await waitFor(() => expect(detailRequestCount).toBe(2));
        });

        it("should open a selected ticket's details and close the dialog", async () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            fireEvent.click(await screen.findByText("Implement login"));

            await screen.findByRole("heading", { name: "View Ticket #1" });
            const dialog = screen.getByRole("dialog");
            expect(dialog).toHaveTextContent("Ticket #1");
            expect(dialog).toHaveClass(modalStyles.fixedLayout);
            expect(
                within(dialog).queryByRole("button", { name: "Close modal" })
            ).not.toBeInTheDocument();
            const detailsFooter = dialog.querySelector<HTMLElement>(
                `.${modalStyles.footer}`
            );
            if (!detailsFooter) {
                throw new Error("The details modal footer was not rendered.");
            }
            expect(
                within(detailsFooter).getByRole("button", { name: "Cancel" })
            ).toHaveClass(buttonStyles.secondary);
            expect(
                screen.getByRole("heading", {
                    name: "View Ticket #1",
                })
            ).toBeInTheDocument();
            expect(dialog).toHaveTextContent("Implement login");
            const titleField = screen.queryByRole("textbox", { name: "Title" });
            expect(titleField).not.toBeInTheDocument();
            expect(dialog).toHaveTextContent(
                "Implement user authentication"
            );
            expect(dialog).toHaveTextContent("Story");
            expect(dialog).toHaveTextContent("Priority");
            expect(dialog).toHaveTextContent("High");
            expect(
                screen.queryByRole("button", { name: "Edit Ticket" })
            ).toBeInTheDocument();

            fireEvent.click(dialog.parentElement!);
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });

        it("shows assigned team names in the view and edit dialogs", async () => {
            server.use(
                http.get(API_ENDPOINTS.TEAMS, ({ request }) => {
                    const teams = [
                        {
                            id: 1,
                            name: "Platform Team",
                            description: "",
                            is_active: true,
                        },
                        {
                            id: 2,
                            name: "Legacy Team",
                            description: "",
                            is_active: false,
                        },
                    ];
                    const activeFilter = new URL(request.url).searchParams.get("active");

                    return HttpResponse.json(
                        activeFilter === "true"
                            ? teams.filter((team) => team.is_active)
                            : teams
                    );
                })
            );

            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText("Implement login"));

            await screen.findByRole("heading", { name: "View Ticket #1" });
            const detailsDialog = screen.getByRole("dialog");
            expect(detailsDialog).toHaveTextContent("Platform Team");
            expect(detailsDialog).not.toHaveTextContent("Team #1");
            expect(screen.queryByText("Team #1")).not.toBeInTheDocument();

            fireEvent.click(
                await screen.findByRole("button", { name: "Edit Ticket" })
            );

            expect(
                await screen.findByRole("checkbox", { name: "Platform Team" })
            ).toBeChecked();
            expect(
                screen.queryByRole("checkbox", { name: /Legacy Team/ })
            ).not.toBeInTheDocument();
            expect(screen.queryByText("Team #1")).not.toBeInTheDocument();

            const titleTextarea = screen.getByRole("textbox", { name: "Title *" });
            expect(titleTextarea.tagName).toBe("TEXTAREA");
            if (!(titleTextarea instanceof HTMLTextAreaElement)) {
                throw new Error("Expected the title field to be a textarea.");
            }
            expect(titleTextarea).toHaveAttribute("rows", "2");
            expect(titleTextarea).toHaveValue("Implement login");

            Object.defineProperty(titleTextarea, "scrollHeight", {
                configurable: true,
                get: () => (titleTextarea.value.length > 40 ? 100 : 38),
            });
            fireEvent.change(titleTextarea, {
                target: { value: "A".repeat(80) },
            });
            expect(titleTextarea).toHaveStyle({ height: "100px" });
        });

        it("truncates long team names in the view and edit dialogs", async () => {
            const firstTeamName = "T".repeat(60);
            const secondTeamName = "L".repeat(60);
            const fullTeamNames = `${firstTeamName}, ${secondTeamName}`;
            const visibleTeamNames = `${"T".repeat(40)}...`;
            const ticket = { ...backlogTickets[0], teams: [1, 2] };
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json([ticket])
                ),
                http.get(
                    API_ENDPOINTS.TICKET_DETAIL(ticket.id),
                    () => HttpResponse.json(ticket)
                ),
                http.get(API_ENDPOINTS.TEAMS, () =>
                    HttpResponse.json([
                        {
                            id: 1,
                            name: firstTeamName,
                            description: "",
                            is_active: true,
                        },
                        {
                            id: 2,
                            name: secondTeamName,
                            description: "",
                            is_active: true,
                        },
                    ])
                )
            );

            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText("Implement login"));

            await screen.findByRole("heading", { name: "View Ticket #1" });
            const detailsDialog = screen.getByRole("dialog");
            const detailsTeamNames = await within(detailsDialog).findByText(
                visibleTeamNames
            );
            expect(detailsTeamNames).toHaveAttribute("title", fullTeamNames);
            expect(detailsTeamNames).toHaveAttribute("aria-label", fullTeamNames);

            fireEvent.click(
                await screen.findByRole("button", { name: "Edit Ticket" })
            );

            const teamCheckbox = await screen.findByRole("checkbox", {
                name: firstTeamName,
            });
            const editDialog = screen.getByRole("dialog");
            const editFirstTeamName = await within(editDialog).findByText(
                `${"T".repeat(40)}...`
            );
            expect(editFirstTeamName).toHaveAttribute("title", firstTeamName);
            expect(editFirstTeamName).toHaveAttribute("aria-label", firstTeamName);
            const editSecondTeamName = within(editDialog).getByText(
                `${"L".repeat(40)}...`
            );
            expect(editSecondTeamName).toHaveAttribute("title", secondTeamName);
            expect(editSecondTeamName).toHaveAttribute("aria-label", secondTeamName);
            expect(teamCheckbox).toBeChecked();
        });

        it("shows the current priority level in Edit Ticket and submits a changed value", async () => {
            let receivedPayload: unknown;
            server.use(
                http.patch("/api/tickets/:ticketId/", async ({ request }) => {
                    receivedPayload = await request.json();
                    return HttpResponse.json({
                        ...backlogTickets[0],
                        priority_level: "LOW",
                    });
                })
            );

            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText("Implement login"));
            fireEvent.click(
                await screen.findByRole("button", { name: "Edit Ticket" })
            );

            const titleField = await screen.findByRole("textbox", {
                name: "Title *",
            });
            await waitFor(() => expect(titleField).toHaveValue("Implement login"));
            const editDialog = screen.getByRole("dialog");
            expect(editDialog).toHaveClass(modalStyles.fixedLayout);
            expect(
                within(editDialog).queryByRole("button", { name: "Close modal" })
            ).not.toBeInTheDocument();
            const prioritySelect = within(editDialog).getByLabelText(
                /^Priority/
            );
            const editFooter = editDialog.querySelector<HTMLElement>(
                `.${modalStyles.footer}`
            );
            if (!editFooter) {
                throw new Error("The edit modal footer was not rendered.");
            }
            expect(
                within(editFooter).getByRole("button", { name: "Cancel" })
            ).toHaveClass(buttonStyles.secondary);
            expect(prioritySelect).toHaveValue("HIGH");
            fireEvent.change(prioritySelect, { target: { value: "LOW" } });
            fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

            await waitFor(() => expect(receivedPayload).toBeDefined());
            expect(receivedPayload).toHaveProperty("priority_level", "LOW");
        });

        it("allows the estimate to be empty and clears it on save", async () => {
            let receivedPayload: unknown;
            server.use(
                http.patch("/api/tickets/:ticketId/", async ({ request }) => {
                    receivedPayload = await request.json();
                    return HttpResponse.json({
                        ...backlogTickets[0],
                        estimate_points: null,
                    });
                })
            );

            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText("Implement login"));
            fireEvent.click(
                await screen.findByRole("button", { name: "Edit Ticket" })
            );

            const estimate = await screen.findByLabelText("Estimate Points");
            await waitFor(() => expect(estimate).toHaveValue(5));
            expect(estimate).not.toHaveAccessibleName(/\*/);
            fireEvent.change(estimate, { target: { value: "" } });
            fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

            await waitFor(() => expect(receivedPayload).toBeDefined());
            expect(receivedPayload).toHaveProperty("estimate_points", null);
        });

        it("shows ticket status read-only and does not submit it", async () => {
            let receivedPayload: unknown;
            server.use(
                http.patch("/api/tickets/:ticketId/", async ({ request }) => {
                    receivedPayload = await request.json();
                    return HttpResponse.json(backlogTickets[0]);
                })
            );

            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText("Implement login"));
            fireEvent.click(
                await screen.findByRole("button", { name: "Edit Ticket" })
            );

            const titleField = await screen.findByRole("textbox", {
                name: "Title *",
            });
            await waitFor(() => expect(titleField).toHaveValue("Implement login"));
            const editDialog = screen.getByRole("dialog");
            const statusField = within(editDialog).getByLabelText("Status");
            expect(statusField).toHaveValue("To Do");
            expect(statusField).toBeDisabled();
            expect(statusField.parentElement).toHaveAttribute(
                "title",
                "Editable only in Team Boards"
            );

            fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
            await waitFor(() => expect(receivedPayload).toBeDefined());
            expect(receivedPayload).not.toHaveProperty("status");
        });

        it("shows a success notification and refreshes tickets after saving edits", async () => {
            server.use(
                http.patch("/api/tickets/:ticketId/", () =>
                    HttpResponse.json({
                        ...backlogTickets[0],
                        title: "Implement SSO login",
                    })
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText("Implement login"));
            fireEvent.click(
                await screen.findByRole("button", { name: "Edit Ticket" })
            );

            const titleField = await screen.findByRole("textbox", {
                name: "Title *",
            });
            await waitFor(() => expect(titleField).toHaveValue("Implement login"));
            fireEvent.change(titleField, {
                target: { value: "Implement SSO login" },
            });
            fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

            expect(
                await screen.findByText("Ticket updated successfully!")
            ).toBeVisible();
        });

    });

    describe("Modal behaviour", () => {

        it("keeps priority visible and unchanged when bug is selected", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();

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

        it("should open the modal when Create Ticket is clicked", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();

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

        it("should close the modal when Cancel is clicked", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();

            fireEvent.click(
                screen.getByRole("button", { name: "Cancel" })
            );

            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });

        it("should reset the form when the modal is closed and reopened", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();
            fillValidForm();

            fireEvent.click(
                screen.getByRole("button", { name: "Cancel" })
            );

            openModal();

            expect(
                screen.getByLabelText(/^Title/)
            ).toHaveValue("");

            expect(
                screen.getByLabelText(/^Description$/i)
            ).toHaveValue("");

            expect(
                screen.getByLabelText("Estimate Points")
            ).toHaveValue(null);
            expect(
                within(screen.getByRole("dialog"))
                    .getByLabelText(/^Priority/)
            ).toHaveValue("");
        });

        it("should hide the parent field when Epic is selected", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();

            fireEvent.change(
                screen.getByLabelText("Type *"),
                { target: { value: "EPIC" } }
            );

            expect(
                screen.queryByLabelText("Parent")
            ).not.toBeInTheDocument();
        });

        it("refreshes parent ticket options when opening Create Ticket without resetting active table filters", async () => {
            let currentTickets = [...backlogTickets];
            const newlyAddedParent = {
                ...backlogTickets[0],
                id: 99,
                type: "EPIC" as const,
                title: "New Parent Epic",
            };

            server.use(
                http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    const status = new URL(request.url).searchParams.get("status");
                    return HttpResponse.json(
                        status === "TODO"
                            ? currentTickets.filter((t) => t.status === "TODO")
                            : currentTickets
                    );
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });
            await screen.findByText("Implement login");

            fireEvent.click(screen.getByRole("button", { name: "Status" }));
            fireEvent.click(screen.getByRole("checkbox", { name: "To Do" }));
            await waitFor(() => {
                expect(
                    screen.queryByText("Set up CI pipeline")
                ).not.toBeInTheDocument();
            });

            currentTickets = [...backlogTickets, newlyAddedParent];

            openModal();

            const parentSelect = await screen.findByLabelText("Parent");
            await waitFor(() => {
                expect(
                    within(parentSelect).getByRole("option", {
                        name: /New Parent Epic/,
                    })
                ).toBeInTheDocument();
            });

            expect(
                screen.queryByText("Set up CI pipeline")
            ).not.toBeInTheDocument();
        });

    });

    describe("Form validation", () => {

        it("requires a ticket title but allows an empty estimate", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();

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
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();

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
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();
            fillValidForm();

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

    });

    describe("API error handling", () => {

        it("should display an error notification when the API request fails", async () => {
            server.use(
                http.post("/api/tickets/", () => {
                    return HttpResponse.json(
                        { detail: "parent: An epic cannot have a parent." },
                        { status: 400 }
                    );
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();
            fillValidForm();

            fireEvent.click(
                screen.getByRole("button", { name: "Create ticket" })
            );

            expect(
                await screen.findByRole("alert")
            ).toHaveTextContent(
                "parent: An epic cannot have a parent."
            );
        });

        it("should preserve form values when the API request fails", async () => {
            server.use(
                http.post("/api/tickets/", () => {
                    return HttpResponse.json(
                        { detail: "Server error" },
                        { status: 500 }
                    );
                })
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();
            fillValidForm();

            fireEvent.click(
                screen.getByRole("button", { name: "Create ticket" })
            );

            await screen.findByText("Server error", { exact: true });

            expect(
                screen.getByLabelText(/^Title/)
            ).toHaveValue("Implement login");

            expect(
                screen.getByLabelText(/^Description$/i)
            ).toHaveValue("Implement user authentication");

            expect(
                screen.getByLabelText("Estimate Points")
            ).toHaveValue(5);

            expect(screen.getByRole("dialog")).toBeInTheDocument();
        });

    });

});
