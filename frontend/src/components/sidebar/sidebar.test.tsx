import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { saveSessionUser } from "../../features/authentication/authenticationSession";
import { loginUser } from "../../features/authentication/tests/authentication.fixtures";
import { MainLayout } from "../../layouts/mainLayout/mainLayout";
import layoutStyles from "../../layouts/mainLayout/mainLayout.module.css";
import { AuthProvider } from "../../features/authentication/authContext";
import styles from "./sidebar.module.css";

function renderLayout() {
    const router = createMemoryRouter(
        [{
            path: "/",
            element: <AuthProvider><MainLayout /></AuthProvider>,
            children: [
                { path: "overview", element: <h1>Overview page</h1> },
                { path: "teams", element: <h1>Teams page</h1> },
            ],
        }],
        { initialEntries: ["/overview"] }
    );
    return render(<RouterProvider router={router} />);
}

const sidebar = () => screen.getByRole("complementary");
const collapseButton = () => screen.getByRole("button", { name: "Collapse menu" });
const openButton = () => screen.getByRole("button", { name: "Keep menu open" });

// jsdom has no layout: the collapsed class is what reserves 65px instead of 228px.
function expectCollapsed(isCollapsed: boolean) {
    const layout = sidebar().parentElement;
    if (isCollapsed) expect(layout).toHaveClass(layoutStyles.collapsed);
    else expect(layout).not.toHaveClass(layoutStyles.collapsed);
}

describe("Collapsible sidebar (S5-08)", () => {
    beforeEach(() => {
        sessionStorage.clear();
        saveSessionUser(loginUser);
    });
    afterEach(() => sessionStorage.clear());

    it("collapses and opens again with the button", () => {
        renderLayout();
        expectCollapsed(false);
        expect(collapseButton()).toHaveAttribute("aria-expanded", "true");

        fireEvent.click(collapseButton());
        expectCollapsed(true);
        expect(openButton()).toHaveAttribute("aria-expanded", "false");

        fireEvent.click(openButton());
        expectCollapsed(false);
    });

    it("opens over the page while hovering the button, until the mouse leaves the menu", () => {
        renderLayout();
        fireEvent.click(collapseButton());
        expect(sidebar()).not.toHaveClass(styles.peeking);

        fireEvent.mouseEnter(openButton());
        expect(sidebar()).toHaveClass(styles.peeking);
        // the page keeps its place
        expectCollapsed(true);

        // from the button to the links: still inside the menu
        fireEvent.mouseLeave(openButton(), { relatedTarget: screen.getByRole("link", { name: "Teams" }) });
        expect(sidebar()).toHaveClass(styles.peeking);

        fireEvent.mouseLeave(sidebar());
        expect(sidebar()).not.toHaveClass(styles.peeking);
        expectCollapsed(true);
    });

    it("does not open when hovering an icon, or the button of an open menu", () => {
        renderLayout();
        fireEvent.mouseEnter(collapseButton());
        expect(sidebar()).not.toHaveClass(styles.peeking);

        fireEvent.click(collapseButton());
        fireEvent.mouseEnter(screen.getByRole("link", { name: "Teams" }));
        expect(sidebar()).not.toHaveClass(styles.peeking);
    });

    it("keeps the menu open when the button is clicked while hovering", () => {
        renderLayout();
        fireEvent.click(collapseButton());
        fireEvent.mouseEnter(openButton());
        fireEvent.click(openButton());

        expectCollapsed(false);
        expect(sidebar()).not.toHaveClass(styles.peeking);
    });

    it("stays collapsed on another page and after a reload", () => {
        const page = renderLayout();
        fireEvent.click(collapseButton());
        fireEvent.click(screen.getByRole("link", { name: "Teams" }));
        expect(screen.getByRole("heading", { name: "Teams page" })).toBeVisible();
        expectCollapsed(true);

        page.unmount();
        renderLayout();
        expectCollapsed(true);
    });

    it("gives the button and every icon an accessible name and a tooltip", () => {
        renderLayout();
        expect(collapseButton()).toHaveAttribute("title", "Collapse menu");
        fireEvent.click(collapseButton());

        const menu = within(sidebar());
        const controls = [...menu.getAllByRole("link"), ...menu.getAllByRole("button")];
        expect(controls).toHaveLength(8);
        controls.forEach((control) => {
            expect(control).toHaveAccessibleName();
            expect(control).toHaveAttribute("title", control.getAttribute("aria-label"));
        });
    });
});
