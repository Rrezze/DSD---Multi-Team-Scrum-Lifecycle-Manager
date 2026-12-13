import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";

import Notification from "./notification";
import styles from "./notification.module.css";

describe("Notification", () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it("automatically disappears after 5 seconds", () => {
        vi.useFakeTimers();

        render(
            <Notification
                type="success"
                message="Ticket created successfully!"
            />
        );

        expect(screen.getByRole("status")).toHaveTextContent(
            "Ticket created successfully!"
        );

        act(() => {
            vi.advanceTimersByTime(4_999);
        });

        expect(screen.getByRole("status")).toBeInTheDocument();

        act(() => {
            vi.advanceTimersByTime(1);
        });

        expect(screen.queryByRole("status")).not.toBeInTheDocument();
        expect(vi.getTimerCount()).toBe(0);
    });

    it("is positioned at the bottom-middle of the screen", () => {
        render(
            <Notification
                type="success"
                message="Ticket created successfully!"
            />
        );

        expect(screen.getByRole("status")).toHaveClass(styles.bottomCenter);
    });

    it("can be dismissed manually and clears its timer", () => {
        vi.useFakeTimers();

        render(
            <Notification
                type="success"
                message="Ticket created successfully!"
            />
        );

        expect(vi.getTimerCount()).toBe(1);
        fireEvent.click(
            screen.getByRole("button", { name: "Close notification" })
        );

        expect(screen.queryByRole("status")).not.toBeInTheDocument();
        expect(vi.getTimerCount()).toBe(0);
    });

    it("cleans up its timer when unmounted", () => {
        vi.useFakeTimers();

        const { unmount } = render(
            <Notification type="warning" message="Review this change." />
        );
        expect(vi.getTimerCount()).toBe(1);

        unmount();

        expect(vi.getTimerCount()).toBe(0);
    });

    it("shows a replacement immediately and gives it a fresh 5-second duration", () => {
        vi.useFakeTimers();

        const { rerender } = render(
            <Notification type="success" message="First notification" />
        );

        act(() => {
            vi.advanceTimersByTime(5_000);
        });
        expect(screen.queryByRole("status")).not.toBeInTheDocument();

        rerender(
            <Notification type="error" message="Replacement notification" />
        );

        expect(screen.getByRole("alert")).toHaveTextContent(
            "Replacement notification"
        );
        expect(vi.getTimerCount()).toBe(1);

        act(() => {
            vi.advanceTimersByTime(4_999);
        });
        expect(screen.getByRole("alert")).toBeInTheDocument();
        act(() => {
            vi.advanceTimersByTime(1);
        });
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it.each([
        ["success", "status"],
        ["error", "alert"],
        ["warning", "status"],
        ["info", "status"],
    ] as const)("continues to render %s notifications", (type, role) => {
        render(
            <Notification type={type} message={`${type} notice`} />
        );

        expect(screen.getByRole(role)).toHaveTextContent(`${type} notice`);
    });
});
