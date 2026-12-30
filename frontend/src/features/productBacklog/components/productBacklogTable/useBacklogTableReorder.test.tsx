import { useState } from "react";
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { http, HttpResponse } from "msw";

import { server } from "../../../../tests/mocks/server";
import { backlogTickets } from "../../tests/productBacklog.fixtures";
import useBacklogTableReorder from "./useBacklogTableReorder";

const first = { ...backlogTickets[0], priority: 1 };
const second = { ...backlogTickets[1], priority: 2 };
const dragSecondOverFirst = { active: { id: second.id }, over: { id: first.id } } as DragEndEvent;

// The page owns the tickets, like ProductBacklog
const renderReorder = () => renderHook(() => {
    const [tickets, setTickets] = useState([first, second]);
    const table = useBacklogTableReorder({ tickets, canReorder: true, onReordered: setTickets });
    return { ...table, setTickets };
});
type Hook = ReturnType<typeof renderReorder>["result"];
const titles = (hook: Hook) => hook.current.orderedTickets.map(({ title }) => title);
const refreshFirst = (hook: Hook) => hook.current.setTickets((tickets) =>
    tickets.map((ticket) => (ticket.id === first.id ? { ...ticket, title: "Fresh title" } : ticket))
);

describe("useBacklogTableReorder", () => {
    it("keeps the new order when a ticket is updated afterwards", async () => {
        server.use(http.post("/api/tickets/reorder/", () =>
            HttpResponse.json([{ ...second, priority: 1 }, { ...first, priority: 2 }])
        ));
        const { result } = renderReorder();
        await act(() => result.current.handleDragEnd(dragSecondOverFirst));
        expect(titles(result)).toEqual([second.title, first.title]);

        act(() => refreshFirst(result));
        expect(titles(result)).toEqual([second.title, "Fresh title"]);
    });

    it("doesn't move the rows during a drag, and shows the new tickets at the end of it", () => {
        const { result } = renderReorder();
        act(() => result.current.handleDragStart({ active: { id: second.id } } as DragStartEvent));
        act(() => result.current.setTickets([second]));
        expect(titles(result)).toEqual([first.title, second.title]);

        act(() => result.current.handleDragCancel());
        expect(titles(result)).toEqual([second.title]);
    });

    it("doesn't go back to the old order when a ticket is updated during the save", async () => {
        let answer = () => {};
        const answered = new Promise<void>((resolve) => { answer = resolve; });
        server.use(http.post("/api/tickets/reorder/", async () => {
            await answered;
            return HttpResponse.json([{ ...second, priority: 1 }, { ...first, title: "Fresh title", priority: 2 }]);
        }));
        const { result } = renderReorder();
        let saving = Promise.resolve();
        act(() => { saving = result.current.handleDragEnd(dragSecondOverFirst); });
        act(() => refreshFirst(result));
        expect(titles(result)).toEqual([second.title, first.title]);

        await act(async () => {
            answer();
            await saving;
        });
        expect(titles(result)).toEqual([second.title, "Fresh title"]);
    });
});
