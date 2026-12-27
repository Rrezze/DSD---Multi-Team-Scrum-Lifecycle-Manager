import { configure } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./mocks/server";

// The first render of a page can take more than the default 1 second on a
// slow machine such as the CI, which made the Teams tests fail sometimes.
configure({ asyncUtilTimeout: 3000 });
beforeAll(() => {
    server.listen({
        onUnhandledFrame: "error",
    });
});

afterEach(() => {
    server.resetHandlers();
});

afterAll(() => {
    server.close();
});