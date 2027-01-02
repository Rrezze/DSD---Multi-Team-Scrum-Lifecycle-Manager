import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

import useAutoReload from "./useAutoReload";

const INTERVAL = 5 * 60_000;
const comeBack = () => act(async () => { window.dispatchEvent(new Event("focus")); });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function renderAutoReload(reload = vi.fn(async () => { })) {
    const hook = renderHook(
        ({ paused }) => useAutoReload(reload, { intervalMs: INTERVAL, paused }),
        { initialProps: { paused: false } }
    );
    return { reload, ...hook };
}

describe("useAutoReload", () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("reloads at every interval until the page is closed", async () => {
        const { reload, unmount } = renderAutoReload();
        await wait(INTERVAL - 1);
        expect(reload).not.toHaveBeenCalled();
        await wait(1);
        expect(reload).toHaveBeenCalledTimes(1);
        await wait(INTERVAL);
        expect(reload).toHaveBeenCalledTimes(2);

        unmount();
        await wait(INTERVAL);
        await comeBack();
        expect(reload).toHaveBeenCalledTimes(2);
    });

    it("reloads once when the user comes back, even if the browser says it twice", async () => {
        let finish = () => { };
        const { reload } = renderAutoReload(
            vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }))
        );
        await wait(30_000);
        await act(async () => {
            window.dispatchEvent(new Event("focus"));
            document.dispatchEvent(new Event("visibilitychange"));
        });
        expect(reload).toHaveBeenCalledTimes(1);

        await act(async () => finish());
        await wait(30_000);
        await comeBack();
        expect(reload).toHaveBeenCalledTimes(2);
    });

    it("doesn't reload in the first 30 seconds, nor twice in 30 seconds", async () => {
        const { reload } = renderAutoReload();
        await wait(29_999);
        await comeBack();
        expect(reload).not.toHaveBeenCalled();
        await wait(1);
        await comeBack();
        await wait(29_999);
        await comeBack();
        expect(reload).toHaveBeenCalledTimes(1);
        await wait(1);
        await comeBack();
        expect(reload).toHaveBeenCalledTimes(2);
    });

    it("doesn't reload while paused or hidden", async () => {
        const { reload, rerender } = renderAutoReload();
        rerender({ paused: true });
        await comeBack();
        await wait(INTERVAL);
        expect(reload).not.toHaveBeenCalled();

        rerender({ paused: false });
        const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
        await wait(INTERVAL);
        expect(reload).not.toHaveBeenCalled();

        visibility.mockReturnValue("visible");
        await comeBack();
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("tries again after a failed reload", async () => {
        const { reload } = renderAutoReload(vi.fn(async () => { throw new Error("offline"); }));
        await wait(30_000);
        await comeBack();
        await wait(30_000);
        await comeBack();
        expect(reload).toHaveBeenCalledTimes(2);
    });
});
