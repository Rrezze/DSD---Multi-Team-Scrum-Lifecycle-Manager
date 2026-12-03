import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import { AuthProvider } from "../../authentication/authContext";
import { saveSessionUser } from "../../authentication/authenticationSession";
import { backlogTickets } from "../../productBacklog/tests/productBacklog.fixtures";
import {
    capacityFixtures,
    sprintFiveFixture,
    sprintFixtures,
    teamFixtures,
} from "./sprintPlanning.fixtures";
import { createSprintPlanningHandlers } from "./sprintPlanning.handlers";
import SprintPlanning from "../sprintPlanning";
import { addCalendarDays, formatSprintDate, getTodayDateInputValue } from "../sprintPlanningUtils";

const renderSprintPlanning = (element: ReactElement) =>
    render(element, { wrapper: AuthProvider });

describe("Sprint Planning", () => {
    beforeEach(() => {
        server.resetHandlers();
        server.use(...createSprintPlanningHandlers());
        sessionStorage.removeItem("scrumflow.user");
        sessionStorage.removeItem("scrumflow.sprintPlanning.selectedSprintId");
        sessionStorage.removeItem("scrumflow.sprintPlanning.selectedTeamId");
        saveSessionUser({
            id: 1,
            username: "owner",
            first_name: "Product",
            last_name: "Owner",
            role: "PRODUCT_OWNER",
        });
    });

    it("does not allow developers to create sprints", async () => {
        saveSessionUser({
            id: 2,
            username: "developer",
            first_name: "Dev",
            last_name: "User",
            role: "DEVELOPER",
        });
        renderSprintPlanning(<SprintPlanning />);

        const sprintPicker = await screen.findByRole("combobox", { name: "Select sprint" });
        expect(sprintPicker).toHaveTextContent("Sprint 3");
        expect(screen.queryByRole("button", { name: "+ Create Sprint" }))
            .not.toBeInTheDocument();
    });

    it("keeps sprint planning view-only for engineering managers", async () => {
        saveSessionUser({
            id: 3,
            username: "manager",
            first_name: "Engineering",
            last_name: "Manager",
            role: "ENGINEERING_MANAGER",
        });
        renderSprintPlanning(<SprintPlanning />);

        await screen.findByRole("region", { name: "Backlog items" });

        expect(screen.queryByRole("button", { name: "+ New sprint" }))
            .not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Sprint options" }))
            .not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Add Implement login to sprint" }))
            .not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Remove .* from sprint/ }))
            .not.toBeInTheDocument();
        expect(screen.getByText("Sprint planning is view only.")).toBeInTheDocument();
    });

    it("defaults to the first team and lists only teams in the planning team dropdown", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        await screen.findByRole("region", { name: "Backlog items" });
        const teamPicker = screen.getByRole("combobox", { name: "Planning team" });
        await waitFor(() => expect(teamPicker).toHaveTextContent("Platform"));

        fireEvent.click(teamPicker);
        const teamOptions = within(screen.getByRole("listbox", { name: "Teams" }))
            .getAllByRole("option")
            .map((option) => option.textContent);

        expect(teamOptions).toEqual(["Platform", "Integration"]);
        expect(screen.queryByRole("option", { name: "Select a team" })).toBeNull();
    });

    it("shows sprint duration choices in a styled dropdown", async () => {
        renderSprintPlanning(<SprintPlanning />);

        fireEvent.click(await screen.findByRole("button", { name: "+ Create Sprint" }));
        const durationPicker = screen.getByRole("combobox", { name: "Duration" });
        expect(durationPicker).toHaveTextContent("2 weeks");

        fireEvent.click(durationPicker);
        const durationOptions = within(
            screen.getByRole("listbox", { name: "Sprint duration" })
        );
        expect(durationOptions.getAllByRole("option").map((option) => option.textContent))
            .toEqual(["1 week", "2 weeks", "3 weeks", "4 weeks", "Custom"]);
        expect(durationOptions.getByRole("option", { name: "2 weeks" }))
            .toHaveAttribute("aria-selected", "true");

        fireEvent.click(durationOptions.getByRole("option", { name: "3 weeks" }));
        expect(durationPicker).toHaveTextContent("3 weeks");
        expect(durationPicker).toHaveAttribute("aria-expanded", "false");

        fireEvent.click(durationPicker);
        fireEvent.click(
            within(screen.getByRole("listbox", { name: "Sprint duration" }))
                .getByRole("option", { name: "Custom" })
        );
        expect(screen.getByRole("spinbutton", { name: "Duration in days" })).toHaveValue(14);
    });

    it("restores the selected sprint and team after remounting", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: sprintFixtures,
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
        const firstRender = renderSprintPlanning(<SprintPlanning />);

        const sprintPicker = await screen.findByRole("combobox", { name: "Select sprint" });
        await waitFor(() => expect(sprintPicker).toHaveTextContent("Sprint 3"));
        fireEvent.click(sprintPicker);
        fireEvent.click(screen.getByRole("option", { name: /Sprint 5/ }));

        const teamPicker = await screen.findByRole("combobox", { name: "Planning team" });
        await waitFor(() => expect(teamPicker).toHaveTextContent("Platform"));
        fireEvent.click(teamPicker);
        fireEvent.click(screen.getByRole("option", { name: "Integration" }));
        await waitFor(() => expect(teamPicker).toHaveTextContent("Integration"));

        firstRender.unmount();
        renderSprintPlanning(<SprintPlanning />);

        const restoredSprintPicker = await screen.findByRole("combobox", { name: "Select sprint" });
        await waitFor(() => expect(restoredSprintPicker).toHaveTextContent("Sprint 5"));
        const restoredTeamPicker = await screen.findByRole("combobox", { name: "Planning team" });
        await waitFor(() => expect(restoredTeamPicker).toHaveTextContent("Integration"));
    });

    it("assigns a dragged ticket to only the selected team", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [
                    { ...backlogTickets[0], teams: [1, 2] },
                    backlogTickets[1],
                ],
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        const backlog = await screen.findByRole("region", { name: "Backlog items" });
        const card = (await within(backlog).findByRole("heading", {
            name: "Implement login",
        })).closest("article");
        if (!card) throw new Error("Backlog ticket card was not rendered.");

        const storedData = new Map<string, string>();
        const dataTransfer = {
            setData: (type: string, value: string) => storedData.set(type, value),
            getData: (type: string) => storedData.get(type) ?? "",
            effectAllowed: "move",
        };
        fireEvent.dragStart(card, { dataTransfer });
        const sprintTasks = screen.getByRole("region", { name: "Sprint tasks" });
        fireEvent.drop(sprintTasks, { dataTransfer });

        const sprintCard = await within(sprintTasks).findByRole("article");
        expect(sprintCard).toHaveTextContent("Platform");
        expect(sprintCard).not.toHaveTextContent("Integration");
    });

    it("keeps backlog tickets ordered by priority", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                tickets: [...backlogTickets].reverse(),
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        const backlog = await screen.findByRole("region", { name: "Backlog items" });
        await within(backlog).findByRole("heading", { name: "Implement login" });
        const visibleTitles = within(backlog)
            .getAllByRole("heading", { level: 3 })
            .map((heading) => heading.textContent);

        expect(visibleTitles).toEqual(["Implement login", "Set up CI pipeline"]);
    });

    it("truncates long ticket titles in backlog items", async () => {
        const fullTitle = "T".repeat(90);
        server.use(
            ...createSprintPlanningHandlers({
                tickets: [{ ...backlogTickets[0], title: fullTitle }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        const backlog = await screen.findByRole("region", { name: "Backlog items" });
        const titleHeading = await within(backlog).findByRole("heading", {
            level: 3,
            name: fullTitle,
        });

        expect(titleHeading.textContent).toBe(`${"T".repeat(69)}…`);
        expect(titleHeading.textContent).toHaveLength(70);
        expect(titleHeading).toHaveAttribute("title", fullTitle);
    });

    it("keeps sprint tickets and returned backlog tickets ordered by priority", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        const backlog = await screen.findByRole("region", { name: "Backlog items" });
        const sprintTasks = screen.getByRole("region", { name: "Sprint tasks" });
        await within(backlog).findByRole("heading", { name: "Implement login" });
        fireEvent.click(await within(backlog).findByRole("button", {
            name: "Add Set up CI pipeline to sprint",
        }));
        fireEvent.click(screen.getByRole("checkbox", { name: "Platform" }));
        fireEvent.click(screen.getByRole("button", { name: "Add to sprint" }));
        await within(sprintTasks).findByText("Set up CI pipeline");
        fireEvent.click(within(backlog).getByRole("button", {
            name: "Add Implement login to sprint",
        }));
        fireEvent.click(screen.getByRole("button", { name: "Add to sprint" }));
        await within(sprintTasks).findByText("Implement login");

        const sprintTitles = within(sprintTasks)
            .getAllByRole("heading", { level: 3 })
            .map((heading) => heading.textContent);
        expect(sprintTitles).toEqual(["Implement login", "Set up CI pipeline"]);

        fireEvent.click(
            within(sprintTasks).getByRole("button", { name: "Remove Set up CI pipeline from sprint" })
        );
        await waitFor(() => {
            const backlogTitles = within(backlog)
                .getAllByRole("heading", { level: 3 })
                .map((heading) => heading.textContent);
            expect(backlogTitles).toEqual(["Set up CI pipeline"]);
        });

        fireEvent.click(
            within(sprintTasks).getByRole("button", { name: "Remove Implement login from sprint" })
        );
        await waitFor(() => {
            const backlogTitles = within(backlog)
                .getAllByRole("heading", { level: 3 })
                .map((heading) => heading.textContent);
            expect(backlogTitles).toEqual(["Implement login", "Set up CI pipeline"]);
        });
    });

    it("loads team capacity and moves backlog tickets into and out of the draft", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        const backlog = await screen.findByRole("region", { name: "Backlog items" });
        fireEvent.click(
            await within(backlog).findByRole("button", { name: "Add Implement login to sprint" })
        );
        fireEvent.click(screen.getByRole("button", { name: "Add to sprint" }));

        const sprintTasks = screen.getByRole("region", { name: "Sprint tasks" });
        expect(await within(sprintTasks).findByText("Implement login")).toBeInTheDocument();
        expect(screen.getByText("5 / 30 pts")).toBeInTheDocument();
        expect(within(backlog).queryByText("Implement login")).not.toBeInTheDocument();
        expect(await screen.findByRole("status")).toHaveTextContent("Ticket added to sprint.");

        fireEvent.click(
            within(sprintTasks).getByRole("button", { name: "Remove Implement login from sprint" })
        );

        expect(await within(backlog).findByText("Implement login")).toBeInTheDocument();
        expect(screen.getByText("0 / 30 pts")).toBeInTheDocument();
        expect(await screen.findByRole("status")).toHaveTextContent("Ticket returned to backlog.");
    });

    it("searches teams and assigns a ticket to multiple teams from the Add picker", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        const backlog = await screen.findByRole("region", { name: "Backlog items" });
        fireEvent.click(
            await within(backlog).findByRole("button", { name: "Add Implement login to sprint" })
        );

        const integrationSearch = screen.getByRole("searchbox", {
            name: "Search teams for Implement login",
        });
        fireEvent.change(integrationSearch, { target: { value: "Integration" } });
        const integrationCheckbox = screen.getByRole("checkbox", { name: "Integration" });
        expect(integrationCheckbox).toBeInTheDocument();
        fireEvent.click(integrationCheckbox);
        fireEvent.click(screen.getByRole("button", { name: "Add to sprint" }));

        const sprintTasks = screen.getByRole("region", { name: "Sprint tasks" });
        const card = await within(sprintTasks).findByRole("article");
        expect(card).toHaveTextContent("Platform");
        expect(card).toHaveTextContent("Integration");

        fireEvent.click(screen.getByRole("combobox", { name: "Planning team" }));
        fireEvent.click(screen.getByRole("option", { name: "Integration" }));
        expect(await within(sprintTasks).findByText("Implement login")).toBeInTheDocument();
    });

    it("does not allow adding a ticket when no teams are checked", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        const backlog = await screen.findByRole("region", { name: "Backlog items" });
        fireEvent.click(
            await within(backlog).findByRole("button", { name: "Add Implement login to sprint" })
        );
        fireEvent.click(screen.getByRole("checkbox", { name: "Platform" }));

        expect(screen.getByText("Select at least one team to continue.")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add to sprint" })).toBeDisabled();
        expect(within(backlog).getByText("Implement login")).toBeInTheDocument();
        expect(
            within(screen.getByRole("region", { name: "Sprint tasks" })).queryByRole("article")
        ).not.toBeInTheDocument();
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
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        fireEvent.click(await screen.findByRole("button", { name: "+ Create Sprint" }));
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
        fireEvent.click(screen.getByRole("button", { name: "Add to sprint" }));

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
        renderSprintPlanning(<SprintPlanning />);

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
        renderSprintPlanning(<SprintPlanning />);

        fireEvent.click(await screen.findByRole("button", { name: "+ Create Sprint" }));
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
        renderSprintPlanning(<SprintPlanning />);

        fireEvent.click(await screen.findByRole("button", { name: "+ Create Sprint" }));
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Unsaved sprint" },
        });
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint goal/i }), {
            target: { value: "Unsaved goal" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        fireEvent.click(screen.getByRole("button", { name: "+ Create Sprint" }));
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
        renderSprintPlanning(<SprintPlanning />);

        fireEvent.click(await screen.findByRole("button", { name: "+ Create Sprint" }));
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Sprint that fails" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Create sprint" }));

        const alerts = await screen.findAllByRole("alert");
        expect(alerts).toHaveLength(2);
        expect(alerts[0]).toHaveTextContent("Sprint creation failed.");
    });
});
