import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { http, HttpResponse } from "msw";
import type { ComponentProps } from "react";

import TicketForm from "./ticketForm";
import type { EditTicketData } from "./ticketForm";
import API_ENDPOINTS from "../../constants/apiEndPoints";
import { saveSessionUser } from "../../features/authentication/authenticationSession";
import { loginUser } from "../../features/authentication/tests/authentication.fixtures";
import { backlogTickets } from "../../features/productBacklog/tests/productBacklog.fixtures";
import { sprintFixtures } from "../../features/sprintPlanning/tests/sprintPlanning.fixtures";
import { teamOne, teamTwo } from "../../features/teams/tests/teams.fixtures";
import { server } from "../../tests/mocks/server";

const ticket: EditTicketData = {
    ...backlogTickets[0],
    teams: [teamOne.id],
    assignees: [],
};

type FormProps = Partial<ComponentProps<typeof TicketForm>>;

// With the options of the backlog
function renderForm(changes: Partial<EditTicketData> = {}, props: FormProps = {}) {
    const onSave = vi.fn<ComponentProps<typeof TicketForm>["onSave"]>(async () => { });
    const onStatusChange = vi.fn();
    render(
        <TicketForm
            ticket={{ ...ticket, ...changes }}
            tickets={backlogTickets}
            showPriority
            showSprint
            sprints={sprintFixtures}
            estimateRequired={false}
            layout={{ form: "", body: "", footer: "" }}
            onSave={onSave}
            onCancel={() => { }}
            onStatusChange={onStatusChange}
            {...props}
        />
    );
    return { onSave, onStatusChange };
}

const save = () => fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
const field = (name: string) => screen.getByLabelText(name);
const change = (name: string, value: string) =>
    fireEvent.change(field(name), { target: { value } });

async function savedPayload(onSave: ReturnType<typeof renderForm>["onSave"]) {
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave.mock.calls[0][0]).toBe(ticket.id);
    return onSave.mock.calls[0][1];
}

describe("TicketForm", () => {
    let teamSprints: (string | null)[] = [];

    beforeEach(() => {
        saveSessionUser({ ...loginUser, role: "DEVELOPER" });
        teamSprints = [];
        // teamOne is in every sprint, teamTwo only in Sprint 5
        server.use(http.get(API_ENDPOINTS.TEAMS, ({ request }) => {
            const sprint = new URL(request.url).searchParams.get("sprint");
            teamSprints.push(sprint);
            return HttpResponse.json(
                sprint === null || sprint === "5" ? [teamOne, teamTwo] : [teamOne]
            );
        }));
    });

    it("shows the current priority and saves a changed value", async () => {
        const { onSave } = renderForm();
        expect(field("Priority")).toHaveValue("HIGH");
        change("Priority", "LOW");
        expect(await savedPayload(onSave)).toHaveProperty("priority_level", "LOW");
    });

    it("allows the estimate to be empty and clears it on save", async () => {
        const { onSave } = renderForm();
        expect(field("Estimate Points")).toHaveValue(5);
        change("Estimate Points", "");
        expect(await savedPayload(onSave)).toHaveProperty("estimate_points", null);
    });

    it("doesn't save without a title", () => {
        const { onSave } = renderForm();
        change("Title *", " ");
        save();
        expect(screen.getByText("Title is required.")).toBeVisible();
        expect(onSave).not.toHaveBeenCalled();
    });

    it("offers only the parents that the type allows, and clears one that no longer fits", () => {
        renderForm({ type: "TASK", parent: 11 }, {
            tickets: [
                { id: 10, type: "EPIC", title: "Epic" },
                { id: 11, type: "STORY", title: "Story" },
                { id: 12, type: "TASK", title: "Task" },
                { id: 13, type: "BUG", title: "Bug" },
            ],
        });
        const parents = () => within(field("Parent"))
            .getAllByRole<HTMLOptionElement>("option")
            .map((option) => option.value).filter(Boolean);

        expect(parents()).toEqual(["10", "11"]);
        change("Type *", "BUG");
        expect(parents()).toEqual(["10", "11"]);
        expect(field("Parent")).toHaveValue("11");

        change("Type *", "STORY");
        expect(field("Parent")).toHaveValue("");
        change("Type *", "EPIC");
        expect(screen.queryByLabelText("Parent")).toBeNull();
    });

    it("cuts long parent titles without changing their ID", () => {
        const title = "E".repeat(80);
        renderForm({}, { tickets: [{ id: 9, type: "EPIC", title }] });
        const option = within(field("Parent")).getByRole("option", { name: `(#9 - Epic) ${title}` });
        expect(option.textContent).toBe(`(#9 - Epic) ${"E".repeat(45)}...`);
        expect(option.textContent).toHaveLength(60);
        expect(option).toHaveValue("9");
    });

    it("cuts long team names only when asked, with the full name in the tooltip", async () => {
        const name = "T".repeat(60);
        server.use(http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json([{ ...teamOne, name }])));
        renderForm({}, { truncateTeamNames: true });
        expect(await screen.findByRole("checkbox", { name })).toBeChecked();
        expect(screen.getByText(`${"T".repeat(40)}...`)).toHaveAttribute("title", name);
    });

    it("doesn't offer deactivated teams", async () => {
        // like the backend: the deactivated ones are left out only when asked
        server.use(http.get(API_ENDPOINTS.TEAMS, ({ request }) => {
            const onlyActive = new URL(request.url).searchParams.get("active") === "true";
            const legacy = { ...teamTwo, name: "Legacy Team", is_active: false };
            return HttpResponse.json(onlyActive ? [teamOne] : [teamOne, legacy]);
        }));
        renderForm();
        expect(await screen.findByRole("checkbox", { name: teamOne.name })).toBeChecked();
        expect(screen.queryByRole("checkbox", { name: /Legacy Team/ })).toBeNull();
    });

    it("saves the description as it was typed, also from the preview", async () => {
        const { onSave, onStatusChange } = renderForm();
        change("Description", "- **one**");
        fireEvent.click(screen.getByRole("button", { name: "Preview" }));
        expect(screen.getByText("one").tagName).toBe("STRONG");
        expect(onStatusChange).toHaveBeenLastCalledWith("dirty");
        expect(await savedPayload(onSave)).toHaveProperty("description", "- **one**");
    });

    it("keeps what the user typed when the page gives it newer data", () => {
        const form = (title: string) => (
            <TicketForm
                ticket={{ ...ticket, title }}
                tickets={[]}
                layout={{ form: "", body: "", footer: "" }}
                onSave={async () => { }}
                onCancel={() => { }}
            />
        );
        const { rerender } = render(form("Old"));
        change("Title *", "Typed");
        rerender(form("New"));
        expect(field("Title *")).toHaveValue("Typed");
    });

    it("sends nothing and closes when nothing changed", () => {
        const onCancel = vi.fn();
        const { onSave } = renderForm({}, { onCancel });
        change("Title *", "Other");
        change("Title *", ticket.title);
        save();
        expect(onSave).not.toHaveBeenCalled();
        expect(onCancel).toHaveBeenCalledOnce();
    });

    it("tells if there are unsaved changes, and not when they are undone", async () => {
        const { onStatusChange } = renderForm({ teams: [teamTwo.id, teamOne.id] });
        const team = await screen.findByRole("checkbox", { name: teamTwo.name });
        expect(onStatusChange).toHaveBeenLastCalledWith("clean");

        const edits: [string, string, string][] = [
            ["Title *", "Other", ticket.title],
            ["Type *", "TASK", ticket.type],
            ["Priority", "LOW", "HIGH"],
            ["Estimate Points", "8", "5"],
            ["Description", "Other", ticket.description!],
        ];
        for (const [name, value, original] of edits) {
            change(name, value);
            expect(onStatusChange).toHaveBeenLastCalledWith("dirty");
            change(name, original);
            expect(onStatusChange).toHaveBeenLastCalledWith("clean");
        }
        // the order of the teams doesn't count
        fireEvent.click(team);
        expect(onStatusChange).toHaveBeenLastCalledWith("dirty");
        fireEvent.click(team);
        expect(onStatusChange).toHaveBeenLastCalledWith("clean");
    });

    it("doesn't lose the changes when 'Remove assignees?' is cancelled", async () => {
        server.use(
            http.get("/api/memberships/", () => HttpResponse.json([])),
            http.get(API_ENDPOINTS.USERS, () => HttpResponse.json([]))
        );
        const { onSave, onStatusChange } = renderForm({
            sprint: 5,
            assignees: [101],
            assignee_names: ["Ana Horvat"],
        }, { showAssignees: true });
        fireEvent.click(await screen.findByRole("checkbox", { name: teamTwo.name }));
        save();
        const warning = await screen.findByRole("dialog", { name: "Remove assignees?" });
        // nothing was sent yet: leaving must still ask
        expect(onStatusChange).toHaveBeenLastCalledWith("dirty");
        fireEvent.click(within(warning).getByRole("button", { name: "Cancel" }));

        await waitFor(() => expect(screen.getByRole("button", { name: "Save Changes" })).toBeEnabled());
        expect(screen.getByText("Ana Horvat")).toBeVisible();
        expect(screen.getByRole("checkbox", { name: teamTwo.name })).toBeChecked();
        expect(onSave).not.toHaveBeenCalled();
    });

    describe("sprint and teams", () => {
        const sprintSelect = () => screen.getByRole("combobox", { name: "Assigned Sprint" });
        const teamBox = (name: string) => screen.queryByRole("checkbox", { name });

        // The select waits for the teams
        const teamsLoaded = async () => {
            await screen.findByRole("checkbox", { name: teamOne.name });
            await waitFor(() => expect(sprintSelect()).toBeEnabled());
        };
        const chooseSprint = async (name: RegExp) => {
            await teamsLoaded();
            fireEvent.click(sprintSelect());
            fireEvent.click(screen.getByRole("option", { name }));
        };

        it("moves a ticket into a sprint and offers only sprints that haven't finished", async () => {
            const { onSave } = renderForm();
            await teamsLoaded();
            expect(sprintSelect()).toHaveTextContent("No sprint");
            fireEvent.click(sprintSelect());
            expect(
                within(screen.getByRole("listbox")).getAllByRole("option")
                    .map((option) => option.textContent?.match(/^(No sprint|Sprint \d)/)?.[0])
            ).toEqual(["No sprint", "Sprint 5", "Sprint 6", "Sprint 7"]);
            fireEvent.click(screen.getByRole("option", { name: /^Sprint 6/ }));
            await waitFor(() => expect(sprintSelect()).toHaveTextContent("Sprint 6"));
            // the team list follows the selected sprint
            expect(teamSprints.at(-1)).toBe("6");
            expect(await savedPayload(onSave)).toHaveProperty("sprint", 6);
        });

        it("saves the sprint and the teams even when their section is closed", async () => {
            const { onSave } = renderForm({ teams: [] });
            await chooseSprint(/^Sprint 5/);
            await waitFor(() => expect(teamBox(teamOne.name)).toBeEnabled());
            fireEvent.click(teamBox(teamOne.name)!);
            fireEvent.click(screen.getByText("Sprint", { selector: "summary" }));
            expect(field("Assigned Sprint")).not.toBeVisible();
            expect(await savedPayload(onSave)).toMatchObject({ sprint: 5, teams: [teamOne.id] });
        });

        it("moves a ticket back to the product backlog", async () => {
            const { onSave } = renderForm({ sprint: 5 });
            await chooseSprint(/^No sprint$/);
            await waitFor(() => expect(sprintSelect()).toHaveTextContent("No sprint"));
            expect(await savedPayload(onSave)).toHaveProperty("sprint", null);
        });

        it("doesn't send the sprint when it wasn't changed", async () => {
            const { onSave } = renderForm({ sprint: 5 });
            change("Title *", "New title");
            expect(await savedPayload(onSave)).not.toHaveProperty("sprint");
        });

        it("doesn't let a ticket leave a finished sprint", async () => {
            renderForm({ sprint: 3 });
            await screen.findByRole("checkbox", { name: teamOne.name });
            expect(sprintSelect()).toBeDisabled();
            expect(sprintSelect()).toHaveTextContent("Sprint 3");
            expect(sprintSelect()).toHaveAccessibleDescription(
                "This sprint has finished, so the ticket can't be moved."
            );
        });

        it("removes the teams that aren't in the new sprint, after a warning", async () => {
            const { onSave } = renderForm({ sprint: 5, teams: [teamOne.id, teamTwo.id] });
            await chooseSprint(/^Sprint 6/);
            const warning = await screen.findByRole("dialog", { name: "Change sprint?" });
            expect(warning).toHaveTextContent("not in Sprint 6");
            expect(within(warning).getAllByRole("listitem").map((item) => item.textContent))
                .toEqual([teamTwo.name]);
            // nothing changes before the confirmation
            expect(sprintSelect()).toHaveTextContent("Sprint 5");
            fireEvent.click(within(warning).getByRole("button", { name: "Change Sprint" }));

            expect(warning).not.toBeInTheDocument();
            await waitFor(() => expect(sprintSelect()).toHaveTextContent("Sprint 6"));
            expect(teamBox(teamOne.name)).toBeChecked();
            expect(teamBox(teamTwo.name)).toBeNull();
            expect(await savedPayload(onSave)).toMatchObject({ sprint: 6, teams: [teamOne.id] });
        });

        it("keeps the sprint and the teams when the warning is cancelled", async () => {
            const { onSave } = renderForm({ sprint: 5, teams: [teamOne.id, teamTwo.id] });
            await chooseSprint(/^Sprint 6/);
            const warning = await screen.findByRole("dialog", { name: "Change sprint?" });
            fireEvent.click(within(warning).getByRole("button", { name: "Cancel" }));

            await waitFor(() => expect(sprintSelect()).toBeEnabled());
            expect(sprintSelect()).toHaveTextContent("Sprint 5");
            expect(teamBox(teamTwo.name)).toBeChecked();
            change("Title *", "New title");
            const payload = await savedPayload(onSave);
            expect(payload).toHaveProperty("teams", [teamOne.id, teamTwo.id]);
            expect(payload).not.toHaveProperty("sprint");
        });

        it("doesn't warn when every team is in the new sprint, and lists its teams", async () => {
            renderForm({ sprint: 6 });
            await teamsLoaded();
            expect(teamBox(teamTwo.name)).toBeNull();
            await chooseSprint(/^No sprint$/);
            // without a sprint, any active team can be picked
            expect(await screen.findByRole("checkbox", { name: teamTwo.name })).not.toBeChecked();
            expect(teamBox(teamOne.name)).toBeChecked();
            expect(screen.queryByRole("dialog")).toBeNull();
        });

        it("keeps the sprint when the teams of the new one can't be loaded", async () => {
            renderForm({ sprint: 5 });
            await teamsLoaded();
            server.use(http.get(API_ENDPOINTS.TEAMS, () =>
                HttpResponse.json({ detail: "Teams unavailable" }, { status: 400 })
            ));
            await chooseSprint(/^Sprint 6/);
            expect(await screen.findByText(/Teams unavailable/)).toBeVisible();
            expect(sprintSelect()).toHaveTextContent("Sprint 5");
            expect(sprintSelect()).toBeEnabled();
        });

        it("disables the select when the sprints can't be loaded", async () => {
            renderForm({}, { sprints: [], sprintsError: "Sprints unavailable" });
            await screen.findByRole("checkbox", { name: teamOne.name });
            expect(sprintSelect()).toBeDisabled();
            expect(sprintSelect()).toHaveAccessibleDescription("Sprints unavailable");
        });
    });
});
