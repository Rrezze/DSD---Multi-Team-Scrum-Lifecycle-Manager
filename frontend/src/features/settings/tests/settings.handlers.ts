import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { initialVersions, type ApiVersionFixture } from "./settings.fixtures";

interface ApiVersionPayload {
    name?: string;
    description?: string;
    is_current?: boolean;
    start_date?: string;
    end_date?: string | null;
}

export function createSettingsHandlers() {
    let versions = initialVersions.map((version) => ({ ...version }));
    let nextId = Math.max(...versions.map((version) => version.id)) + 1;

    return [
        http.get(API_ENDPOINTS.VERSIONS, ({ request }) => {
            const params = new URL(request.url).searchParams;
            const name = params.get("name")?.trim().toLowerCase();
            const status = params.get("status");
            const startDate = params.get("start_date");
            const endDate = params.get("end_date");

            const filteredVersions = versions.filter((version) => {
                const matchesName = !name || version.name.toLowerCase().includes(name);
                const matchesStatus = !status
                    || version.is_current === (status === "active");
                const matchesDate = (
                    !startDate || !version.end_date || version.end_date >= startDate
                ) && (
                    !endDate || version.start_date <= endDate
                );
                return matchesName && matchesStatus && matchesDate;
            });

            return HttpResponse.json(filteredVersions);
        }),

        http.get("/api/versions/:versionId/", ({ params }) => {
            const version = versions.find(
                (item) => item.id === Number(params.versionId)
            );
            return version
                ? HttpResponse.json(version)
                : HttpResponse.json({ detail: "Not found." }, { status: 404 });
        }),

        http.post(API_ENDPOINTS.VERSIONS, async ({ request }) => {
            const payload = await request.json() as ApiVersionPayload;
            if (payload.is_current) {
                versions = versions.map((version) => ({
                    ...version,
                    is_current: false,
                }));
            }

            const created: ApiVersionFixture = {
                id: nextId++,
                name: payload.name ?? "",
                description: payload.description ?? "",
                is_current: payload.is_current ?? false,
                start_date: payload.start_date ?? "",
                end_date: payload.end_date ?? null,
                created_at: "2026-12-01T10:00:00Z",
            };
            versions = [...versions, created];
            return HttpResponse.json(created, { status: 201 });
        }),

        http.patch("/api/versions/:versionId/", async ({ params, request }) => {
            const versionId = Number(params.versionId);
            const payload = await request.json() as ApiVersionPayload;
            const existing = versions.find((version) => version.id === versionId);
            if (!existing) {
                return HttpResponse.json({ detail: "Not found." }, { status: 404 });
            }

            if (payload.is_current) {
                versions = versions.map((version) => ({
                    ...version,
                    ...(version.id === versionId
                        ? {
                            name: payload.name ?? version.name,
                            description: payload.description ?? version.description,
                            start_date: payload.start_date ?? version.start_date,
                            end_date: payload.end_date ?? version.end_date,
                        }
                        : {}),
                    is_current: version.id === versionId,
                }));
            } else {
                versions = versions.map((version) =>
                    version.id === versionId
                        ? { ...version, ...payload }
                        : version
                );
            }

            const updated = versions.find((version) => version.id === versionId);
            return HttpResponse.json(updated);
        }),

        http.delete("/api/versions/:versionId/", ({ params }) => {
            const versionId = Number(params.versionId);
            const version = versions.find((item) => item.id === versionId);
            if (!version) {
                return HttpResponse.json({ detail: "Not found." }, { status: 404 });
            }
            if (version.is_current) {
                return HttpResponse.json(
                    { detail: "The current product version cannot be deleted." },
                    { status: 400 }
                );
            }

            versions = versions.filter((item) => item.id !== versionId);
            return new HttpResponse(null, { status: 204 });
        }),
    ];
}
