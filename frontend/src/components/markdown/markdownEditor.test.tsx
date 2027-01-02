import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import MarkdownEditor from "./markdownEditor";

function Editor({ text = "" }: { text?: string }) {
    const [value, setValue] = useState(text);
    return <MarkdownEditor aria-label="Description" value={value} onChange={setValue} />;
}
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const preview = () => screen.getByRole("region", { name: "Description preview" });

describe("MarkdownEditor", () => {
    it("previews the text just typed, and goes back without losing it", () => {
        render(<Editor text="Old" />);
        const textarea = screen.getByRole("textbox", { name: "Description" });
        fireEvent.change(textarea, { target: { value: "**New**" } });

        click("Preview");
        expect(within(preview()).getByText("New").tagName).toBe("STRONG");
        expect(textarea).not.toBeVisible();

        click("Write");
        expect(textarea).toBeVisible();
        expect(textarea).toHaveValue("**New**");
        expect(screen.queryByRole("region")).toBeNull();
    });

    it("says when there is nothing to preview", () => {
        render(<Editor text="  " />);
        click("Preview");
        expect(preview()).toHaveTextContent("Nothing to preview.");
    });
});
