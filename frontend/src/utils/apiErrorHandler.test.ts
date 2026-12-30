import { describe, expect, it } from "vitest";

import { getApiErrorMessage } from "./apiErrorHandler";

describe("getApiErrorMessage", () => {
    it("shows the explanation of the server", () => {
        expect(getApiErrorMessage({ detail: "An epic cannot have a parent." }, 400))
            .toBe("An epic cannot have a parent.");
    });

    it.each([
        [500, "Something went wrong on the server. Please try again."],
        [400, "Unable to complete the request."],
    ])("shows a readable message for an empty %s response", (status, message) => {
        expect(getApiErrorMessage(null, status)).toBe(message);
    });
});
