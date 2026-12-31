import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { http, HttpResponse } from "msw";

import EditTicket from "./editTicket";
import styles from "./ticketForm.module.css";
import API_ENDPOINTS from "../../constants/apiEndPoints";
import { saveSessionUser } from "../../features/authentication/authenticationSession";
import { loginUser } from "../../features/authentication/tests/authentication.fixtures";
import { backlogTickets } from "../../features/productBacklog/tests/productBacklog.fixtures";
import { fieldLabels } from "../../tests/fieldLabels";
import { server } from "../../tests/mocks/server";

describe("EditTicket", () => {
    beforeEach(() => {
        saveSessionUser({ ...loginUser, role: "ENGINEERING_MANAGER" });
        server.use(http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json([])));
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
        fireEvent.change(screen.getByLabelText("Title *"), { target: { value: "New title" } });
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
        expect(type).toHaveClass(styles.fullWidth);

        fireEvent.change(screen.getByLabelText("Type *"), { target: { value: "BUG" } });
        expect(fieldLabels().slice(0, 4)).toEqual([
            "Title", "Type", "Found in Version", "Priority",
        ]);
        expect(type).not.toHaveClass(styles.fullWidth);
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

    describe("Found in Version", () => {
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
