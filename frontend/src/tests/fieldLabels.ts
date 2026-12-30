import { screen } from "@testing-library/react";

// The field names of the open window, from top to bottom
export const fieldLabels = () =>
    Array.from(screen.getByRole("dialog").querySelectorAll("label, summary"))
        .map((label) => label.textContent?.replace("*", "").trim());
