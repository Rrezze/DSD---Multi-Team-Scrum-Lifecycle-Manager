import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import MarkdownText from "./markdownText";

describe("MarkdownText", () => {
    it("formats titles, bold and lists", () => {
        render(<MarkdownText text={"# Done when\n\nIt is **ready**\n\n- first\n- second"} />);
        // below the titles of the page
        expect(screen.getByRole("heading", { name: "Done when", level: 3 })).toBeVisible();
        expect(screen.getByText("ready").tagName).toBe("STRONG");
        expect(screen.getAllByRole("listitem").map((item) => item.textContent))
            .toEqual(["first", "second"]);
    });

    it("keeps plain text as it is, with its line breaks", () => {
        const { container } = render(<MarkdownText text={"First line\nSecond line\n\nNew paragraph"} />);
        const paragraphs = container.querySelectorAll("p");
        expect(paragraphs).toHaveLength(2);
        expect(paragraphs[0].querySelectorAll("br")).toHaveLength(1);
        expect(paragraphs[0]).toHaveTextContent("First line Second line");
    });

    it("shows HTML as text and never runs it", () => {
        const html = '<img src="x" onerror="alert(1)"><script>alert(2)</script>';
        const { container } = render(<MarkdownText text={`${html}\n\nHi <b onclick="alert(3)">you</b>`} />);
        expect(container.querySelector("img, script, b, [onclick], [onerror]")).toBeNull();
        expect(container).toHaveTextContent(html);
    });

    it("opens links in a new tab, but not the ones that run code", () => {
        const { container } = render(
            <MarkdownText text="[site](https://example.com) [bad](javascript:alert(1))" />
        );
        const site = screen.getByRole("link", { name: "site" });
        expect(site).toHaveAttribute("href", "https://example.com");
        expect(site).toHaveAttribute("target", "_blank");
        expect(site).toHaveAttribute("rel", "noopener noreferrer");
        expect(container.innerHTML).not.toContain("javascript:");
    });

    it("never loads images", () => {
        const { container } = render(<MarkdownText text="![Chart](https://example.com/a.png)" />);
        expect(container.querySelector("img")).toBeNull();
        expect(screen.getByText("Chart")).toBeVisible();
    });
});
