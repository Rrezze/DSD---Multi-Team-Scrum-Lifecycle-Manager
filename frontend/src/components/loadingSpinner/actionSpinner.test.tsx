import { act, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { delay, http, HttpResponse } from "msw";

import apiClient from "../../services/apiClient";
import { server } from "../../tests/mocks/server";
import ActionSpinner from "./actionSpinner";

const wait = (ms: number) =>
    act(() => new Promise((resolve) => setTimeout(resolve, ms)));

describe("ActionSpinner", () => {
    it("shows while a slow action runs and disappears after it", async () => {
        server.use(
            http.post("/api/test/", async () => {
                await delay(600);
                return HttpResponse.json({});
            })
        );
        render(<ActionSpinner />);

        void apiClient.request("/api/test/", { method: "POST" });

        expect(await screen.findByRole("status")).toBeInTheDocument();
        await waitFor(() =>
            expect(screen.queryByRole("status")).not.toBeInTheDocument()
        );
    });

    it("also disappears when the action fails", async () => {
        server.use(
            http.delete("/api/test/", async () => {
                await delay(600);
                return HttpResponse.error();
            })
        );
        render(<ActionSpinner />);

        const request = apiClient.request("/api/test/", { method: "DELETE" });
        const failure = expect(request).rejects.toThrow("Unable to connect");

        expect(await screen.findByRole("status")).toBeInTheDocument();
        await failure;
        await waitFor(() =>
            expect(screen.queryByRole("status")).not.toBeInTheDocument()
        );
    });

    it("doesn't show for fast actions or for loading data in the background", async () => {
        server.use(
            http.post("/api/test/", () => HttpResponse.json({})),
            http.get("/api/test/", async () => {
                await delay(600);
                return HttpResponse.json({});
            })
        );
        render(<ActionSpinner />);

        void apiClient.request("/api/test/", { method: "POST" });
        void apiClient.request("/api/test/");

        await wait(500);
        expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });
});