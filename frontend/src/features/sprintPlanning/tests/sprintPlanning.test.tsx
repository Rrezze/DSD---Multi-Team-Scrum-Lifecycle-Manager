import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import { capacityFixtures, sprintFiveFixture, teamFixtures } from "./sprintPlanning.fixtures";
import { createSprintPlanningHandlers } from "./sprintPlanning.handlers";
import SprintPlanning from "../sprintPlanning";
import { addCalendarDays, formatSprintDate, getTodayDateInputValue } from "../sprintPlanningUtils";
import dropStyles from "../components/sprintTasks/sprintTasks.module.css";
import ticketStyles from "../components/sprintTickets/sprintTickets.module.css";

describe("Sprint Planning", () => {
    beforeEach(() => {
        server.resetHandlers();
        server.use(...createSprintPlanningHandlers());
    });

    it("adds a backlog ticket when dropped into the sprint without a team selected", async () => {
        render(<SprintPlanning />);

        const backlog = await screen.findByRole("region", { name: "Backlog items" });
        const sprintSelect = screen.getByRole("combobox", { name: "Select sprint" });
        fireEvent.click(sprintSelect);
        expect(screen.getByRole("option", { name: /Sprint 6/ })).toHaveTextContent(
            "14/12/2026 – 27/12/2026"
        );
        fireEvent.click(screen.getByRole("option", { name: /Sprint 6/ }));
        expect(screen.getByText("14/12/2026 – 27/12/2026")).toBeInTheDocument();
        await screen.findByRole("button", { name: /Platform/ });
        fireEvent.click(screen.getByRole("combobox", { name: "Select sprint" }));
        fireEvent.change(screen.getByRole("searchbox", { name: "Search sprints" }), {
            target: { value: "Sprint 5" },
        });
        fireEvent.click(screen.getByRole("option", { name: /Sprint 5/ }));
        await screen.findByRole("button", { name: /Platform/ });

        const capacity = screen.getByRole("region", { name: "Team capacity" });
        expect(
            within(capacity).getByRole("button", { name: /Platform/ })
        ).toHaveTextContent("0 / 37");
        expect(
            within(capacity).getByText("Sample team capacities for planning")
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole("combobox", { name: "Planning team" }));
        fireEvent.click(screen.getByRole("option", { name: "Select a team" }));
        const ticketHeading = await within(backlog).findByRole("heading", {
            name: "Implement login",
        });
        const ticketCard = ticketHeading.closest("article");
        if (!ticketCard) throw new Error("Backlog ticket card was not rendered.");

        const storedData = new Map<string, string>();
        const dataTransfer = {
            setData: (type: string, value: string) => storedData.set(type, value),
            getData: (type: string) => storedData.get(type) ?? "",
            effectAllowed: "move",
        };
        fireEvent.dragStart(ticketCard, { dataTransfer });

        const sprintTasks = screen.getByRole("region", { name: "Sprint tasks" });
        const dropTarget = within(sprintTasks).getByText(/Drop a backlog ticket here/);
        fireEvent.dragEnter(sprintTasks, { dataTransfer });
        expect(dropTarget).toHaveClass(dropStyles.dropActive);
        fireEvent.drop(
            dropTarget,
            { dataTransfer }
        );

        expect(within(sprintTasks).getByRole("article")).toHaveClass(ticketStyles.newlyAdded);
        expect(within(sprintTasks).getByText("Implement login")).toBeInTheDocument();
        expect(within(backlog).queryByText("Implement login")).not.toBeInTheDocument();
    });

    it("loads team capacity and moves backlog tickets into and out of the draft", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
        render(<SprintPlanning />);

        const backlog = await screen.findByRole("region", { name: "Backlog items" });
        fireEvent.click(
            await within(backlog).findByRole("button", { name: "Add Implement login to sprint" })
        );

        const sprintTasks = screen.getByRole("region", { name: "Sprint tasks" });
        expect(within(sprintTasks).getByText("Implement login")).toBeInTheDocument();
        expect(screen.getByText("5 / 30 pts")).toBeInTheDocument();
        expect(within(backlog).queryByText("Implement login")).not.toBeInTheDocument();

        fireEvent.click(
            within(sprintTasks).getByRole("button", { name: "Remove Implement login from sprint" })
        );

        expect(within(backlog).getByText("Implement login")).toBeInTheDocument();
        expect(screen.getByText("0 / 30 pts")).toBeInTheDocument();
    });

    it("creates, edits, and deletes a sprint", async () => {
        const existingStartDate = addCalendarDays(getTodayDateInputValue(), -14);
        const existingEndDate = addCalendarDays(getTodayDateInputValue(), -1);
        const startDate = addCalendarDays(getTodayDateInputValue(), 5);
        const endDate = addCalendarDays(startDate, 13);

        server.use(
            ...createSprintPlanningHandlers({
                sprints: [{
                    ...sprintFiveFixture,
                    start_date: existingStartDate,
                    end_date: existingEndDate,
                    goal: "Ship the release",
                }],
            })
        );
        render(<SprintPlanning />);

        fireEvent.click(await screen.findByRole("button", { name: "+ New sprint" }));
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Sprint 6" },
        });
        fireEvent.change(screen.getByLabelText(/^Start date/i), {
            target: { value: startDate },
        });
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint goal/i }), {
            target: { value: "Finish the roadmap" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Create sprint" }));

        await waitFor(() => {
            expect(screen.getByRole("combobox", { name: "Select sprint" })).toHaveTextContent("Sprint 6");
        });
        expect(screen.getByText("2 weeks · Planning")).toBeInTheDocument();
        expect(await screen.findByRole("status")).toHaveTextContent("Sprint created successfully.");

        const backlog = await screen.findByRole("region", { name: "Backlog items" });
        fireEvent.click(
            await within(backlog).findByRole("button", { name: "Add Implement login to sprint" })
        );

        fireEvent.click(screen.getByRole("button", { name: "Sprint options" }));
        fireEvent.click(await screen.findByRole("button", { name: "Edit sprint" }));
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Sprint 6 Updated" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

        await waitFor(() => {
            expect(screen.getByRole("combobox", { name: "Select sprint" })).toHaveTextContent("Sprint 6 Updated");
        });
        expect(await screen.findByRole("status")).toHaveTextContent("Sprint updated successfully.");

        fireEvent.click(screen.getByRole("button", { name: "Sprint options" }));
        fireEvent.click(await screen.findByRole("button", { name: "Delete sprint" }));
        const confirmation = screen.getByRole("dialog");
        expect(
            within(confirmation).getByRole("heading", { name: "Delete Sprint 6 Updated?" })
        ).toBeInTheDocument();
        expect(confirmation).toHaveTextContent(
            `Sprint 6 Updated (${formatSprintDate(startDate)} – ${formatSprintDate(endDate)}) has not started yet.`
        );
        expect(confirmation).toHaveTextContent(
            "Its 1 planned ticket from all teams will go back to the product backlog."
        );
        expect(confirmation).toHaveTextContent("The sprint will be removed for all teams.");
        fireEvent.click(within(confirmation).getByRole("button", { name: "Delete sprint" }));

        await waitFor(() => {
            expect(screen.getByRole("combobox", { name: "Select sprint" })).toHaveTextContent("Sprint 5");
        });
        expect(within(backlog).getByText("Implement login")).toBeInTheDocument();
        expect(await screen.findByRole("status")).toHaveTextContent("Sprint deleted successfully.");
    });

    it("does not offer delete for a sprint that has already started", async () => {
        const startDate = getTodayDateInputValue();
        const endDate = addCalendarDays(startDate, 13);
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [{
                    ...sprintFiveFixture,
                    start_date: startDate,
                    end_date: endDate,
                }],
            })
        );
        render(<SprintPlanning />);

        await waitFor(() => {
            expect(screen.getByRole("combobox", { name: "Select sprint" })).toHaveTextContent("Sprint 5");
        });
        expect(screen.getByText("2 weeks · Active")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Sprint options" }));
        expect(screen.getByRole("button", { name: "Edit sprint" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Delete sprint" })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Edit sprint" }));
        expect(screen.getByLabelText(/^Start date/i)).toBeDisabled();
    });

    it("does not allow past start dates when creating or editing a sprint", async () => {
        const today = getTodayDateInputValue();
        const pastDate = addCalendarDays(today, -1);
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [{
                    ...sprintFiveFixture,
                    start_date: addCalendarDays(today, 7),
                    end_date: addCalendarDays(today, 20),
                }],
            })
        );
        render(<SprintPlanning />);

        fireEvent.click(await screen.findByRole("button", { name: "+ New sprint" }));
        expect(screen.getByLabelText(/^Start date/i)).toHaveAttribute("min", today);
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Past sprint" },
        });
        fireEvent.change(screen.getByLabelText(/^Start date/i), {
            target: { value: pastDate },
        });
        const createForm = screen.getByRole("heading", { name: "Create sprint" }).closest("form");
        if (!createForm) throw new Error("Create sprint form was not rendered.");
        fireEvent.submit(createForm);
        expect(await screen.findByRole("alert")).toHaveTextContent("Start date must be today or later.");

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        fireEvent.click(screen.getByRole("button", { name: "Sprint options" }));
        fireEvent.click(await screen.findByRole("button", { name: "Edit sprint" }));
        expect(screen.getByLabelText(/^Start date/i)).toHaveAttribute("min", today);
        fireEvent.change(screen.getByLabelText(/^Start date/i), {
            target: { value: pastDate },
        });
        const editForm = screen.getByRole("heading", { name: "Edit sprint" }).closest("form");
        if (!editForm) throw new Error("Edit sprint form was not rendered.");
        fireEvent.submit(editForm);
        expect(await screen.findByRole("alert")).toHaveTextContent("Start date must be today or later.");
    });

    it("clears unsaved create form data after closing and reopening", async () => {
        render(<SprintPlanning />);

        fireEvent.click(await screen.findByRole("button", { name: "+ New sprint" }));
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Unsaved sprint" },
        });
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint goal/i }), {
            target: { value: "Unsaved goal" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        fireEvent.click(screen.getByRole("button", { name: "+ New sprint" }));
        expect(screen.getByRole("textbox", { name: /Sprint name/i })).toHaveValue("");
        expect(screen.getByRole("textbox", { name: /Sprint goal/i })).toHaveValue("");
    });

    it("shows an error notification when sprint creation fails", async () => {
        server.use(
            http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json([])),
            http.post(API_ENDPOINTS.SPRINTS, () =>
                HttpResponse.json({ detail: "Sprint creation failed." }, { status: 500 })
            )
        );
        render(<SprintPlanning />);

        fireEvent.click(await screen.findByRole("button", { name: "+ New sprint" }));
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Sprint that fails" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Create sprint" }));

        const alerts = await screen.findAllByRole("alert");
        expect(alerts).toHaveLength(2);
        expect(alerts[0]).toHaveTextContent("Sprint creation failed.");
    });
});
