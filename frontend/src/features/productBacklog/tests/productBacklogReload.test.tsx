import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import { AuthProvider } from "../../authentication/authContext";
import { saveSessionUser } from "../../authentication/authenticationSession";
import { loginUser } from "../../authentication/tests/authentication.fixtures";
import ProductBacklog from "../productBacklog";
import useBacklogData from "../useBacklogData";
import { backlogTickets } from "./productBacklog.fixtures";
import { sprintFixtures } from "../../sprintPlanning/tests/sprintPlanning.fixtures";
import { teamOne } from "../../teams/tests/teams.fixtures";

const [login, pipeline] = backlogTickets;
const added = { ...login, id: 50, title: "Added by someone else" };
const refreshButton = () => screen.getByRole("button", { name: "Refresh tickets" });
const inTable = (title: string) => within(screen.getByRole("table")).queryByText(title);
// 30 seconds later: before that the page doesn't reload by itself
const comeBack = () => act(async () => {
    const later = Date.now() + 30_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    window.dispatchEvent(new Event("focus"));
});

describe("Product Backlog reload", () => {
    let requests: URLSearchParams[];
    let tickets: typeof backlogTickets;
    let isDown: boolean;

    beforeEach(async () => {
        requests = [];
        tickets = [login, pipeline];
        isDown = false;
        saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
        server.use(
            http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json([])),
            http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json([])),
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                const params = new URL(request.url).searchParams;
                requests.push(params);
                return isDown
                    ? HttpResponse.json({ detail: "Server error" }, { status: 500 })
                    : HttpResponse.json(tickets.filter(({ title }) =>
                        title.includes(params.get("search") ?? "")
                    ));
            })
        );
        render(<ProductBacklog />, { wrapper: AuthProvider });
        await screen.findByText(login.title);
        requests = [];
    });
    afterEach(() => {
        vi.restoreAllMocks();
        sessionStorage.clear();
    });

    it("shows the changes of other people when the user comes back to the page", async () => {
        tickets = [pipeline, added];
        await comeBack();
        await waitFor(() => expect(inTable(added.title)).toBeVisible());
        expect(inTable(login.title)).toBeNull();
        expect(requests).toHaveLength(1);
    });

    it("reloads with the button, in the Archive too", async () => {
        tickets = [login, pipeline, added];
        fireEvent.click(refreshButton());
        expect(refreshButton()).toBeDisabled();
        await waitFor(() => expect(inTable(added.title)).toBeVisible());
        await waitFor(() => expect(refreshButton()).toBeEnabled());

        fireEvent.click(screen.getByRole("button", { name: "Archive" }));
        await screen.findByText(login.title);
        requests = [];
        fireEvent.click(refreshButton());
        await waitFor(() => expect(requests).toHaveLength(1));
        expect(requests[0].get("done")).toBe("true");
    });

    it("shows a sprint and a team created in the meantime", async () => {
        const sprint = { ...sprintFixtures[4], name: "New sprint" };
        const planned = { ...login, sprint: sprint.id, teams: [teamOne.id] };
        tickets = [planned];
        server.use(
            http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json([teamOne])),
            http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json([sprint])),
            http.get(API_ENDPOINTS.TICKET_DETAIL(login.id), () => HttpResponse.json(planned))
        );
        fireEvent.click(refreshButton());
        await waitFor(() => expect(refreshButton()).toBeEnabled());

        fireEvent.click(inTable(login.title)!);
        const drawer = within(screen.getByRole("complementary"));
        expect(await drawer.findByText("New sprint")).toBeVisible();
        expect(drawer.getByTitle(teamOne.name)).toBeVisible();
    });

    it("keeps the search", async () => {
        const search = screen.getByRole("textbox", { name: /Search tickets/ });
        fireEvent.change(search, { target: { value: "CI" } });
        await waitFor(() => expect(inTable(login.title)).toBeNull());

        tickets = [login, pipeline, { ...added, title: "Another CI ticket" }];
        fireEvent.click(refreshButton());
        await waitFor(() => expect(inTable("Another CI ticket")).toBeVisible());
        expect(inTable(login.title)).toBeNull();
        expect(search).toHaveValue("CI");
    });

    it("keeps the list after an error, and shows it only after a click on the button", async () => {
        isDown = true;
        await comeBack();
        await waitFor(() => expect(requests).toHaveLength(1));
        await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
        expect(screen.queryByRole("alert")).toBeNull();
        expect(inTable(login.title)).toBeVisible();

        fireEvent.click(refreshButton());
        expect(await screen.findByRole("alert")).toHaveTextContent("Server error");
        expect(inTable(login.title)).toBeVisible();
        expect(refreshButton()).toBeEnabled();
    });

    it("doesn't reload while a window is open", async () => {
        fireEvent.click(screen.getByRole("button", { name: `Delete ticket #${login.id}` }));
        await comeBack();
        expect(requests).toHaveLength(0);

        fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
        await comeBack();
        await waitFor(() => expect(requests).toHaveLength(1));
    });
});

describe("useBacklogData", () => {
    it("ignores a reload that started before a drag, because it has the old order", async () => {
        server.use(
            http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json([])),
            http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json([])),
            http.get(API_ENDPOINTS.TICKETS, () => HttpResponse.json([login, pipeline]))
        );
        const { result } = renderHook(() => useBacklogData());
        await waitFor(() => expect(result.current.tickets).toHaveLength(2));

        await act(async () => {
            const reload = result.current.reloadAll();
            result.current.showReorderedTickets([pipeline, login]);
            expect(await reload).toBeNull();
        });
        expect(result.current.tickets.map(({ id }) => id)).toEqual([pipeline.id, login.id]);
    });
});
