import { trackAction } from "./pendingActions";
import { readSessionUser } from "../features/authentication/authenticationSession";

/**
 * Shared API Client
 *
 * Provides a centralised function for communicating with
 * the backend API.
 *
 * This module is designed to be used across different features of the application,
 */

/**
 * Sends an HTTP request to the backend API.
 *
 * @param endpoint - API endpoint, for example "/api/tickets/".
 * @param options - Standard Fetch API request options.
 * @returns The HTTP response from the backend.
 * @throws Error when the backend cannot be reached.
 */
async function apiRequest(
    endpoint: string,
    options: RequestInit = {}
): Promise<Response> {
    try {
        const headers = new Headers(options.headers);
        if (!headers.has("Content-Type")) {
            headers.set("Content-Type", "application/json");
        }

        const user = readSessionUser();
        if (user) {
            headers.set("X-User-Id", String(user.id));
        }

        const response = await fetch(endpoint, {
            ...options,
            headers,
        });

        // When the backend is down, the proxy in front of it answers instead,
        // with one of these and no JSON.
        if (
            [502, 503, 504].includes(response.status)
            && !response.headers.get("Content-Type")?.includes("json")
        ) {
            throw new Error("The backend is not reachable.");
        }

        return response;
    } catch {
        // Provide a consistent message for network-level failures.
        throw new Error(
            "Unable to connect to the server. Please check your connection and try again."
        );
    }
}

/**
 * Exposes the shared API request function. Everything that changes data
 * (all but GET) also shows the shared spinner while it runs.
 */
const apiClient = {
    request: (endpoint: string, options: RequestInit = {}) =>
        (options.method ?? "GET") === "GET"
            ? apiRequest(endpoint, options)
            : trackAction(apiRequest(endpoint, options)),
};

export default apiClient;
