import { screen } from "@testing-library/react";

// The field names from top to bottom, by default those of the open window
export const fieldLabels = (container: Element = screen.getByRole("dialog")) =>
    Array.from(container.querySelectorAll("label, summary"))
        .map((label) => label.textContent?.replace("*", "").trim());
