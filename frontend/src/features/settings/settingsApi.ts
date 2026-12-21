import type { ProductVersion, ProductVersionInput } from "./settingsTypes";

const mockVersions: ProductVersion[] = [
    {
        id: 1,
        name: "MVP",
        startDate: "2026-11-02",
        endDate: "2026-11-15",
        status: "not active",
        description: "Minimum viable product release.",
    },
    {
        id: 2,
        name: "Alpha",
        startDate: "2026-11-16",
        endDate: "2026-11-29",
        status: "not active",
        description: "Alpha product version.",
    },
    {
        id: 3,
        name: "Beta",
        startDate: "2026-11-30",
        endDate: "2026-12-13",
        status: "not active",
        description: "Beta product version.",
    },
    {
        id: 4,
        name: "Final",
        startDate: "2026-12-14",
        endDate: "2026-12-27",
        status: "active",
        description: "Final product version.",
    },
];

let versions = mockVersions.map((version) => ({ ...version }));
let nextId = 5;

const wait = () => new Promise<void>((resolve) => window.setTimeout(resolve, 150));

export async function getProductVersions(): Promise<ProductVersion[]> {
    await wait();
    return versions.map((version) => ({ ...version }));
}

export async function createProductVersion(
    input: ProductVersionInput
): Promise<ProductVersion> {
    await wait();
    const created: ProductVersion = {
        id: nextId++,
        name: input.name,
        startDate: input.startDate,
        endDate: input.endDate,
        status: input.isActive ? "active" : "not active",
        description: input.description,
    };

    if (created.status === "active") {
        versions = versions.map((version) => ({
            ...version,
            status: "not active",
        }));
    }

    versions = [...versions, created];
    return { ...created };
}

export async function updateProductVersion(
    id: number,
    input: ProductVersionInput
): Promise<ProductVersion> {
    await wait();
    const existing = versions.find((version) => version.id === id);
    if (!existing) {
        throw new Error("Product version not found.");
    }

    if (input.isActive) {
        versions = versions.map((version) => ({
            ...version,
            status: "not active",
        }));
    }

    const updated: ProductVersion = {
        id,
        name: input.name,
        startDate: input.startDate,
        endDate: input.endDate,
        status: input.isActive ? "active" : "not active",
        description: input.description,
    };
    versions = versions.map((version) =>
        version.id === id ? updated : version
    );
    return { ...updated };
}

export async function deleteProductVersion(id: number): Promise<void> {
    await wait();
    if (!versions.some((version) => version.id === id)) {
        throw new Error("Product version not found.");
    }
    versions = versions.filter((version) => version.id !== id);
}
