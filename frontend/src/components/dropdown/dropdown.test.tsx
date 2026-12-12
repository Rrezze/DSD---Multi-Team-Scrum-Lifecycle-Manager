import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";

import Dropdown, { type DropdownOption } from "./dropdown";

const options: DropdownOption[] = [
    { value: "STORY", label: "Story" },
    { value: "BUG", label: "Bug" },
];

describe("Dropdown", () => {
    it("uses plain option buttons for single selection", () => {
        const onChange = vi.fn();
        render(
            <Dropdown
                label="Ticket Type"
                placeholder="All types"
                options={options}
                value={[]}
                onChange={onChange}
            />
        );

        fireEvent.click(
            screen.getByRole("button", { name: "Ticket Type" })
        );
        fireEvent.click(screen.getByRole("button", { name: "Story" }));

        expect(onChange).toHaveBeenCalledWith(["STORY"]);
        expect(screen.queryByRole("button", { name: "Story" }))
            .not.toBeInTheDocument();
        expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    });

    it("clears a single selection with an empty option", () => {
        const onChange = vi.fn();
        render(
            <Dropdown
                label="Ticket Type"
                placeholder="All types"
                options={[
                    { value: "", label: "All types" },
                    ...options,
                ]}
                value={["STORY"]}
                onChange={onChange}
            />
        );

        fireEvent.click(
            screen.getByRole("button", { name: "Ticket Type" })
        );
        fireEvent.click(screen.getByRole("button", { name: "All types" }));

        expect(onChange).toHaveBeenCalledWith([]);
    });

    it("uses checkbox options for multiple selection", () => {
        const onChange = vi.fn();
        render(
            <Dropdown
                multiple
                label="Ticket Type"
                placeholder="All types"
                options={options}
                value={[]}
                onChange={onChange}
            />
        );

        fireEvent.click(
            screen.getByRole("button", { name: "Ticket Type" })
        );
        fireEvent.click(screen.getByRole("checkbox", { name: "Story" }));

        expect(onChange).toHaveBeenCalledWith(["STORY"]);
        expect(screen.getByRole("checkbox", { name: "Story" }))
            .toBeInTheDocument();
    });
});
