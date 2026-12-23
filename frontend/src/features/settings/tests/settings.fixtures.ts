import type { ProductVersionInput } from "../settingsTypes";

export interface ApiVersionFixture {
    id: number;
    name: string;
    description: string;
    is_current: boolean;
    start_date: string;
    end_date: string | null;
    created_at: string;
}

export const initialVersions: ApiVersionFixture[] = [
    {
        id: 1,
        name: "MVP",
        description: "MVP release notes.",
        is_current: false,
        start_date: "2026-11-02",
        end_date: "2026-11-15",
        created_at: "2026-11-01T10:00:00Z",
    },
    {
        id: 2,
        name: "Alpha",
        description: "Alpha release notes.",
        is_current: false,
        start_date: "2026-11-16",
        end_date: "2026-11-29",
        created_at: "2026-11-01T10:00:00Z",
    },
    {
        id: 3,
        name: "Beta",
        description: "",
        is_current: false,
        start_date: "2026-11-30",
        end_date: "2026-12-13",
        created_at: "2026-11-01T10:00:00Z",
    },
    {
        id: 4,
        name: "Final",
        description: "",
        is_current: true,
        start_date: "2026-12-14",
        end_date: "2026-12-27",
        created_at: "2026-11-01T10:00:00Z",
    },
];

export const apiVersion: ApiVersionFixture = {
    id: 12,
    name: "MVP",
    description: "Initial MVP release notes.",
    is_current: true,
    start_date: "2026-12-01",
    end_date: "2026-12-31",
    created_at: "2026-12-01T10:00:00Z",
};

export const versionInput: ProductVersionInput = {
    name: "MVP",
    description: "Initial MVP release notes.",
    startDate: "2026-12-01",
    releaseDate: "2026-12-31",
    isCurrent: true,
};
