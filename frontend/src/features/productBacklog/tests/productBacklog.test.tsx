
import { beforeEach, describe, expect, it } from "vitest";
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { http, HttpResponse } from "msw";

import { AuthProvider } from "../../authentication/authContext";
import { saveSessionUser } from "../../authentication/authenticationSession";
import { loginUser } from "../../authentication/tests/authentication.fixtures";
import ProductBacklog from "../productBacklog";
import { reorderBacklogTicketsToDropIndex } from "../productBacklogUtils";
import { server } from "../../../tests/mocks/server";
import API_ENDPOINTS from "../../../constants/apiEndPoints";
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
        fireEvent.change(screen.getByLabelText(/Ticket title/i), {
            target: { value: "Implement login" },
        });

        fireEvent.change(screen.getByLabelText(/^Description$/i), {
            target: { value: "Implement user authentication" },
        });

        fireEvent.change(screen.getByLabelText(/Estimate points/i), {
            target: { value: "5" },
        });
    };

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

        it("should show a loading message while tickets are being fetched", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            expect(
                screen.getByText("Loading backlog tickets...")
            ).toBeInTheDocument();
        });

        it("should render fetched tickets in the backlog table", async () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            expect(
                await screen.findByText("Implement login")
            ).toBeInTheDocument();
            expect(
                screen.getByText("Set up CI pipeline")
            ).toBeInTheDocument();
            expect(screen.getByText("TODO")).toBeInTheDocument();
            expect(screen.getByText("IN PROGRESS")).toBeInTheDocument();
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

        it("truncates long titles in the backlog table but keeps the full title in details", async () => {
            const fullTitle = "A".repeat(80);
            const visibleTitle = `${"A".repeat(69)}…`;
            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json([
                        { ...backlogTickets[0], title: fullTitle },
                    ])
                )
            );

            render(<ProductBacklog />, { wrapper: AuthProvider });

            const titleCell = await screen.findByText(visibleTitle);
            expect(titleCell.textContent).toHaveLength(70);
            expect(titleCell).toHaveAttribute("title", fullTitle);
            expect(titleCell).toHaveAttribute("aria-label", fullTitle);

            fireEvent.click(titleCell);
            expect(screen.getByRole("dialog")).toHaveTextContent(fullTitle);
        });

        it("truncates long parent names in the backlog table", async () => {
            const fullParentTitle = "P".repeat(80);
            const visibleParentTitle = `#1 — ${"P".repeat(39)}…`;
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
            const expectedLabel = `${prefix}${"E".repeat(60 - Array.from(prefix).length - 1)}…`;

            server.use(
                http.get(API_ENDPOINTS.TICKETS, () =>
                    HttpResponse.json([parentTicket, ticketToEdit])
                )
            );

            saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
            render(<ProductBacklog />, { wrapper: AuthProvider });
            fireEvent.click(await screen.findByText(ticketToEdit.title));
            fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));

            const parentField = screen.getByLabelText("Parent Ticket");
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

                    if (requestCount === 2) {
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
            expect(requestCount).toBe(3);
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

    describe("Ticket details", () => {

        it("should open a selected ticket's details and close the dialog", async () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            fireEvent.click(await screen.findByText("Implement login"));

            const dialog = screen.getByRole("dialog");
            expect(dialog).toHaveTextContent("Ticket #1");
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
            expect(
                screen.queryByRole("button", { name: "Edit Ticket" })
            ).not.toBeInTheDocument();

            fireEvent.click(
                screen.getByRole("button", { name: "Close modal" })
            );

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

            const detailsDialog = screen.getByRole("dialog");
            expect(detailsDialog).toHaveTextContent("Platform Team");
            expect(detailsDialog).not.toHaveTextContent("Team #1");
            expect(screen.queryByText("Team #1")).not.toBeInTheDocument();

            fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));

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
            expect(titleTextarea).toHaveAttribute("rows", "1");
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
            fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));

            const editDialog = screen.getByRole("dialog");
            const statusField = within(editDialog).getByLabelText("Status");
            expect(statusField).toHaveValue("Todo");
            expect(statusField).toBeDisabled();
            expect(statusField.parentElement).toHaveAttribute(
                "title",
                "Editable only in Team Boards"
            );

            fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
            await waitFor(() => expect(receivedPayload).toBeDefined());
            expect(receivedPayload).not.toHaveProperty("status");
        });

    });

    describe("Modal behaviour", () => {

        it("should open the modal when Create Ticket is clicked", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();

            expect(screen.getByRole("dialog")).toBeInTheDocument();

            expect(
                screen.getByRole("heading", {
                    name: "Create new ticket",
                })
            ).toBeInTheDocument();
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
                screen.getByLabelText(/Ticket title/i)
            ).toHaveValue("");

            expect(
                screen.getByLabelText(/^Description$/i)
            ).toHaveValue("");

            expect(
                screen.getByLabelText(/Estimate points/i)
            ).toHaveValue(null);
        });

        it("should hide the parent field when Epic is selected", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();

            fireEvent.change(
                screen.getByLabelText(/^Ticket type\s*\*/i),
                { target: { value: "EPIC" } }
            );

            expect(
                screen.queryByLabelText("Parent ticket")
            ).not.toBeInTheDocument();
        });

    });

    describe("Form validation", () => {

        it("should display validation errors when required fields are empty", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();

            fireEvent.click(
                screen.getByRole("button", { name: "Create ticket" })
            );

            expect(
                screen.getByText("Ticket title is required.")
            ).toBeInTheDocument();
            expect(
                screen.getByText("Estimate points are required.")
            ).toBeInTheDocument();
        });

        it("should reject a non-positive or decimal estimate", () => {
            render(<ProductBacklog />, { wrapper: AuthProvider });

            openModal();

            fireEvent.change(screen.getByLabelText(/Ticket title/i), {
                target: { value: "Implement login" },
            });

            fireEvent.change(screen.getByLabelText(/^Description$/i), {
                target: { value: "Implement authentication" },
            });

            fireEvent.change(screen.getByLabelText(/Estimate points/i), {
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
                });
            });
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
                screen.getByLabelText(/Ticket title/i)
            ).toHaveValue("");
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
                screen.getByLabelText(/Ticket title/i)
            ).toHaveValue("Implement login");

            expect(
                screen.getByLabelText(/^Description$/i)
            ).toHaveValue("Implement user authentication");

            expect(
                screen.getByLabelText(/Estimate points/i)
            ).toHaveValue(5);

            expect(screen.getByRole("dialog")).toBeInTheDocument();
        });

    });

});
