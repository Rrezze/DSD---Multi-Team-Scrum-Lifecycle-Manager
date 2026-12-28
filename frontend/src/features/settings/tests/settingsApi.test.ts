import { beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import {
    createProductVersion,
    deleteProductVersion,
    getProductVersion,
    getProductVersions,
    updateProductVersion,
} from "../settingsApi";
import { apiVersion, versionInput } from "./settings.fixtures";

describe("settingsApi", () => {
    beforeEach(() => {
        server.resetHandlers();
    });

    it("fetches and maps version fields from the API", async () => {
        server.use(
            http.get(API_ENDPOINTS.VERSIONS, () =>
                HttpResponse.json([apiVersion])
            )
        );

        await expect(getProductVersions()).resolves.toEqual([
            {
                id: 12,
                name: "MVP",
                description: "Initial MVP release notes.",
                isCurrent: true,
                startDate: "2026-12-01",
                releaseDate: "2026-12-31",
                createdAt: "2026-12-01T10:00:00Z",
            },
        ]);
    });

    it("sends name, status, and date filters to the versions endpoint", async () => {
        let query = "";
        server.use(
            http.get(API_ENDPOINTS.VERSIONS, ({ request }) => {
                query = new URL(request.url).searchParams.toString();
                return HttpResponse.json([]);
            })
        );

        await getProductVersions({
            name: "Final Release",
            status: "inactive",
            startDate: "2026-11-10",
            endDate: "2026-11-20",
        });

        expect(query).toBe(
            "name=Final+Release&status=inactive&start_date=2026-11-10&end_date=2026-11-20"
        );
    });

    it("sends a single date bound to the versions endpoint", async () => {
        const queries: string[] = [];
        server.use(
            http.get(API_ENDPOINTS.VERSIONS, ({ request }) => {
                queries.push(new URL(request.url).searchParams.toString());
                return HttpResponse.json([]);
            })
        );

        await getProductVersions({ startDate: "2026-11-10" });
        await getProductVersions({ endDate: "2026-11-20" });

        expect(queries).toEqual([
            "start_date=2026-11-10",
            "end_date=2026-11-20",
        ]);
    });

    it("retrieves a version from its detail endpoint", async () => {
        server.use(
            http.get(API_ENDPOINTS.VERSION_DETAIL(apiVersion.id), () =>
                HttpResponse.json(apiVersion)
            )
        );

        await expect(getProductVersion(apiVersion.id)).resolves.toMatchObject({
            id: apiVersion.id,
            name: apiVersion.name,
            description: apiVersion.description,
            isCurrent: true,
        });
    });

    it("creates a version with the backend field names", async () => {
        let receivedPayload: unknown;
        server.use(
            http.post(API_ENDPOINTS.VERSIONS, async ({ request }) => {
                receivedPayload = await request.json();
                return HttpResponse.json(apiVersion, { status: 201 });
            })
        );

        await expect(createProductVersion(versionInput)).resolves.toMatchObject({
            id: apiVersion.id,
            name: apiVersion.name,
        });
        expect(receivedPayload).toEqual({
            name: "MVP",
            description: "Initial MVP release notes.",
            is_current: true,
            start_date: "2026-12-01",
            end_date: "2026-12-31",
        });
    });

    it("sends an unset release date as null", async () => {
        let receivedPayload: unknown;
        server.use(
            http.post(API_ENDPOINTS.VERSIONS, async ({ request }) => {
                receivedPayload = await request.json();
                return HttpResponse.json({ ...apiVersion, end_date: null }, { status: 201 });
            })
        );

        await createProductVersion({ ...versionInput, releaseDate: "" });

        expect(receivedPayload).toEqual({
            name: "MVP",
            description: "Initial MVP release notes.",
            is_current: true,
            start_date: "2026-12-01",
            end_date: null,
        });
    });

    it("updates a version through PATCH with backend field names", async () => {
        let receivedPayload: unknown;
        server.use(
            http.patch(
                API_ENDPOINTS.VERSION_DETAIL(apiVersion.id),
                async ({ request }) => {
                    receivedPayload = await request.json();
                    return HttpResponse.json(apiVersion);
                }
            )
        );

        await expect(
            updateProductVersion(apiVersion.id, versionInput)
        ).resolves.toMatchObject({ isCurrent: true });
        expect(receivedPayload).toEqual({
            name: "MVP",
            description: "Initial MVP release notes.",
            is_current: true,
            start_date: "2026-12-01",
            end_date: "2026-12-31",
        });
    });

    it("surfaces field-level version update errors", async () => {
        server.use(
            http.patch(
                API_ENDPOINTS.VERSION_DETAIL(apiVersion.id),
                () => HttpResponse.json(
                    { is_current: "At least one version must remain active." },
                    { status: 400 }
                )
            )
        );

        await expect(
            updateProductVersion(apiVersion.id, { ...versionInput, isCurrent: false })
        ).rejects.toThrow("At least one version must remain active.");
    });

    it("deletes a version through its detail endpoint", async () => {
        let receivedMethod = "";
        server.use(
            http.delete(API_ENDPOINTS.VERSION_DETAIL(apiVersion.id), ({ request }) => {
                receivedMethod = request.method;
                return new HttpResponse(null, { status: 204 });
            })
        );

        await expect(deleteProductVersion(apiVersion.id)).resolves.toBeUndefined();
        expect(receivedMethod).toBe("DELETE");
    });

    it("surfaces API errors and rejects malformed successful responses", async () => {
        server.use(
            http.get(API_ENDPOINTS.VERSIONS, () =>
                HttpResponse.json({ detail: "Versions are unavailable." }, { status: 503 })
            )
        );
        await expect(getProductVersions()).rejects.toThrow("Versions are unavailable.");

        server.use(
            http.get(API_ENDPOINTS.VERSIONS, () =>
                HttpResponse.json([{ id: 1, name: "Incomplete" }])
            )
        );
        await expect(getProductVersions()).rejects.toThrow(
            "Invalid product versions response."
        );
    });
});
