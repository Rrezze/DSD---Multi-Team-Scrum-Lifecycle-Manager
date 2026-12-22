import API_ENDPOINTS from "../../constants/apiEndPoints";
import apiClient from "../../services/apiClient";
import type { ApiErrorResponse } from "../../types/apiTypes";
import { getApiErrorMessage } from "../../utils/apiErrorHandler";
import type { ProductVersion, ProductVersionInput } from "./settingsTypes";

interface ApiProductVersion {
    id: number;
    version_string: string | null;
    name: string;
    is_current: boolean;
    start_date: string;
    end_date: string | null;
    description?: string;
    created_at: string;
}

interface ProductVersionPayload {
    name: string;
    is_current: boolean;
    start_date: string;
    end_date: string | null;
}

export interface ProductVersionFilters {
    name?: string;
    status?: "active" | "inactive";
    startDate?: string;
    endDate?: string;
}

function isApiProductVersion(value: unknown): value is ApiProductVersion {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return false;
    }

    const version = value as Record<string, unknown>;
    return (
        typeof version.id === "number" &&
        (typeof version.version_string === "string" || version.version_string === null) &&
        typeof version.name === "string" &&
        typeof version.is_current === "boolean" &&
        typeof version.start_date === "string" &&
        (typeof version.end_date === "string" || version.end_date === null) &&
        typeof version.created_at === "string"
    );
}

function toProductVersion(version: ApiProductVersion): ProductVersion {
    return {
        id: version.id,
        versionString: version.version_string,
        name: version.name,
        isCurrent: version.is_current,
        startDate: version.start_date,
        releaseDate: version.end_date,
        createdAt: version.created_at,
    };
}

function toPayload(input: ProductVersionInput): ProductVersionPayload {
    return {
        name: input.name,
        is_current: input.isCurrent,
        start_date: input.startDate,
        end_date: input.releaseDate || null,
    };
}

async function readResponseData(response: Response): Promise<unknown> {
    const responseText = await response.text();

    try {
        return responseText ? JSON.parse(responseText) as unknown : null;
    } catch {
        if (response.ok) {
            throw new Error("Invalid response received from the server.");
        }
        return null;
    }
}

async function readSuccessfulVersion(
    response: Response,
    invalidMessage: string
): Promise<ProductVersion> {
    const data = await readResponseData(response);

    if (!response.ok) {
        throw new Error(
            getApiErrorMessage((data ?? {}) as ApiErrorResponse, response.status)
        );
    }

    if (!isApiProductVersion(data)) {
        throw new Error(invalidMessage);
    }

    return toProductVersion(data);
}

export async function getProductVersions(
    filters: ProductVersionFilters = {}
): Promise<ProductVersion[]> {
    const params = new URLSearchParams();
    if (filters.name) params.set("name", filters.name);
    if (filters.status) params.set("status", filters.status);
    if (filters.startDate) params.set("start_date", filters.startDate);
    if (filters.endDate) params.set("end_date", filters.endDate);

    const query = params.toString();
    const endpoint = query ? `${API_ENDPOINTS.VERSIONS}?${query}` : API_ENDPOINTS.VERSIONS;
    const response = await apiClient.request(endpoint, {
        method: "GET",
    });
    const data = await readResponseData(response);

    if (!response.ok) {
        throw new Error(
            getApiErrorMessage((data ?? {}) as ApiErrorResponse, response.status)
        );
    }

    if (!Array.isArray(data) || !data.every(isApiProductVersion)) {
        throw new Error("Invalid product versions response.");
    }

    return data.map(toProductVersion);
}

export async function getProductVersion(versionId: number): Promise<ProductVersion> {
    const response = await apiClient.request(
        API_ENDPOINTS.VERSION_DETAIL(versionId),
        { method: "GET" }
    );

    return readSuccessfulVersion(response, "Invalid product version response.");
}

export async function createProductVersion(
    input: ProductVersionInput
): Promise<ProductVersion> {
    const response = await apiClient.request(API_ENDPOINTS.VERSIONS, {
        method: "POST",
        body: JSON.stringify(toPayload(input)),
    });

    return readSuccessfulVersion(response, "Invalid created product version response.");
}

export async function updateProductVersion(
    versionId: number,
    input: ProductVersionInput
): Promise<ProductVersion> {
    const response = await apiClient.request(
        API_ENDPOINTS.VERSION_DETAIL(versionId),
        {
            method: "PATCH",
            body: JSON.stringify(toPayload(input)),
        }
    );

    return readSuccessfulVersion(response, "Invalid updated product version response.");
}

export async function deleteProductVersion(versionId: number): Promise<void> {
    const response = await apiClient.request(
        API_ENDPOINTS.VERSION_DETAIL(versionId),
        { method: "DELETE" }
    );

    if (!response.ok) {
        const data = await readResponseData(response);
        throw new Error(
            getApiErrorMessage((data ?? {}) as ApiErrorResponse, response.status)
        );
    }
}
