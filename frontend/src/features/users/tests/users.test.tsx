import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import modalStyles from "../../../components/modal/Modal.module.css";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import { UserRole } from "../usersTypes";
import { AuthProvider } from "../../authentication/authContext";
import { saveSessionUser } from "../../authentication/authenticationSession";
import { loginUser } from "../../authentication/tests/authentication.fixtures";
import Users from "../users";
import { createUsersHandlers } from "./users.handlers";
import {
    existingUser,
    existingUserAbsence,
    sampleAna,
    sampleAnaAbsences,
} from "./users.fixtures";

beforeEach(() => {
    saveSessionUser({ ...loginUser, role: "ENGINEERING_MANAGER" });
    server.resetHandlers();
    server.use(...createUsersHandlers());
});

async function renderUsers() {
    render(<Users />, { wrapper: AuthProvider });
    await screen.findByText("No users have been added yet.");
}

function fillCreateUser(username: string, firstName: string) {
    fireEvent.click(screen.getByRole("button", { name: "+ Create User" }));
    fireEvent.change(screen.getByLabelText(/^Username \*$/), {
        target: { value: username },
    });
    fireEvent.change(screen.getByLabelText("First name"), {
        target: { value: firstName },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create User" }));
}

async function openUserDetails(name: string) {
    fireEvent.click(
        await screen.findByRole("row", { name: `View ${name}` })
    );
    await waitFor(() => {
        expect(
            screen.getByRole("button", { name: "Manage Unavailability" })
        ).toBeEnabled();
    });
}

function dateOffset(offset: number) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

describe("Users", () => {
    it.each(["PRODUCT_OWNER", "DEVELOPER"] as const)(
        "allows %s to view the directory without the Create User action",
        async (role) => {
            saveSessionUser({ ...loginUser, role });
            await renderUsers();
            expect(screen.getByRole("heading", { name: "Users" })).toBeVisible();
            expect(screen.queryByRole("button", { name: "+ Create User" })).toBeNull();
        }
    );

    it("loads users from the API, creates a user, shows its details, and allows editing", async () => {
        server.use(
            http.get(API_ENDPOINTS.USERS, () =>
                HttpResponse.json([existingUser])
            ),
            http.get("/api/users/:userId/absences/", ({ params }) =>
                Number(params.userId) === 12
                    ? HttpResponse.json([existingUserAbsence])
                    : HttpResponse.json([])
            ),
            http.patch("/api/users/:userId/", async ({ params, request }) => {
                const payload = await request.json() as Record<string, unknown>;
                return HttpResponse.json({
                    id: Number(params.userId),
                    username: "ada",
                    email: payload.email,
                    first_name: payload.first_name,
                    last_name: payload.last_name,
                    role: UserRole.DEVELOPER,
                    is_active: true,
                });
            })
        );
        render(<Users />, { wrapper: AuthProvider });

        expect(await screen.findByText("Existing User")).toBeInTheDocument();
        expect(
            screen.getByRole("row", { name: "View Existing User" })
        ).toHaveTextContent("existing");
        expect(
            screen.getByRole("row", { name: "View Existing User" })
        ).toHaveTextContent("1 period (2 days)");
        expect(screen.queryByRole("columnheader", { name: "ID" })).not.toBeInTheDocument();
        expect(screen.getByRole("columnheader", { name: "USERNAME" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "+ Create User" }));
        expect(
            within(screen.getByRole("dialog")).getByLabelText("Role *")
        ).toBeDisabled();
        fireEvent.change(screen.getByLabelText(/^Username \*$/), {
            target: { value: "ada" },
        });
        fireEvent.change(screen.getByLabelText("First name"), {
            target: { value: "Ada" },
        });
        fireEvent.change(screen.getByLabelText("Last name"), {
            target: { value: "Lovelace" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Create User" }));

        expect(await screen.findByText("User created successfully!")).toBeInTheDocument();
        expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
        expect(
            screen.getByRole("row", { name: "View Ada Lovelace" })
        ).toHaveTextContent("Developer");
        expect(
            screen.getByRole("row", { name: "View Ada Lovelace" })
        ).toHaveTextContent("ada");
        expect(
            screen.getByRole("columnheader", { name: "ACTIONS" })
        ).toBeInTheDocument();
        expect(screen.getByText("2", { selector: "strong" })).toBeInTheDocument();

        await openUserDetails("Ada Lovelace");
        expect(screen.getByRole("dialog")).toHaveTextContent("Developer");

        fireEvent.click(screen.getByRole("button", { name: "Edit User" }));
        expect(
            screen.getByLabelText("Role *", { selector: "#edit-user-role" })
        ).toBeDisabled();
        fireEvent.change(screen.getByLabelText("First name"), {
            target: { value: "Ada" },
        });
        fireEvent.change(screen.getByLabelText("Last name"), {
            target: { value: "Byron" },
        });
        fireEvent.change(screen.getByLabelText("Email"), {
            target: { value: "ada.byron@example.com" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

        expect(await screen.findByText("User updated successfully!")).toBeInTheDocument();
        expect(screen.getByText("Ada Byron")).toBeInTheDocument();
        expect(
            screen.getByRole("row", { name: "View Ada Byron" })
        ).toHaveTextContent("Developer");
        expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument();
    });

    it("shows full NAME and USERNAME values at maximum length in the table, with title attributes", async () => {
        const maxFirstName = "F".repeat(30);
        const maxLastName = "L".repeat(30);
        const maxUsername = "u".repeat(30);
        // 61 characters
        const expectedFullName = `${maxFirstName} ${maxLastName}`;

        server.use(
            http.get(API_ENDPOINTS.USERS, () =>
                HttpResponse.json([
                    {
                        ...sampleAna,
                        id: 99,
                        username: maxUsername,
                        first_name: maxFirstName,
                        last_name: maxLastName,
                    },
                ])
            )
        );

        render(<Users />, { wrapper: AuthProvider });

        const row = await screen.findByRole("row", {
            name: `View ${expectedFullName}`,
        });
        const [nameCell, usernameCell] = within(row).getAllByRole("cell");

        expect(nameCell).toHaveTextContent(expectedFullName);
        expect(nameCell).toHaveAttribute("title", expectedFullName);
        expect(nameCell.textContent).toHaveLength(61);

        expect(usernameCell).toHaveTextContent(maxUsername);
        expect(usernameCell).toHaveAttribute("title", maxUsername);
        expect(usernameCell.textContent).toHaveLength(30);
    });

    it("shows total unavailable days across all periods in the table", async () => {
        server.use(
            http.get(API_ENDPOINTS.USERS, () =>
                HttpResponse.json([sampleAna])
            ),
            http.get("/api/users/:userId/absences/", () =>
                HttpResponse.json(sampleAnaAbsences)
            )
        );
        render(<Users />, { wrapper: AuthProvider });

        expect(
            await screen.findByRole("row", { name: "View Ana Dev" })
        ).toHaveTextContent("2 periods (14 days)");
    });

    it("sorts users by ascending ID without showing the ID column", async () => {
        server.use(
            http.get(API_ENDPOINTS.USERS, () =>
                HttpResponse.json([
                    { ...sampleAna, id: 10, username: "high-id", first_name: "High", last_name: "ID" },
                    { ...sampleAna, id: 2, username: "low-id", first_name: "Low", last_name: "ID" },
                ])
            )
        );
        render(<Users />, { wrapper: AuthProvider });

        await screen.findByRole("row", { name: "View Low ID" });
        expect(
            screen.getAllByRole("row")
                .slice(1)
                .map((row) => row.getAttribute("aria-label"))
        ).toEqual(["View Low ID", "View High ID"]);
    });

    it("requires a username and enforces 30 chars limit on it before creating a user", async () => {
        await renderUsers();

        fireEvent.click(screen.getByRole("button", { name: "+ Create User" }));
        fireEvent.click(screen.getByRole("button", { name: "Create User" }));

        expect(screen.getByText("Username is required.")).toBeInTheDocument();

        const usernameInput = screen.getByLabelText(/^Username \*$/);
        expect(usernameInput).toHaveAttribute("maxLength", "30");

        fireEvent.change(usernameInput, {
            target: { value: "u".repeat(31) },
        });
        fireEvent.click(screen.getByRole("button", { name: "Create User" }));

        expect(
            screen.getByText("Username must be at most 30 characters.")
        ).toBeInTheDocument();
        expect(
            screen.queryByText("Username is required.")
        ).not.toBeInTheDocument();
    });

    it("enforces 30 chars limit on first name and last name when creating a user", async () => {
        await renderUsers();

        fireEvent.click(screen.getByRole("button", { name: "+ Create User" }));

        const firstNameInput = screen.getByLabelText("First name");
        const lastNameInput = screen.getByLabelText("Last name");

        expect(firstNameInput).toHaveAttribute("maxLength", "30");
        expect(lastNameInput).toHaveAttribute("maxLength", "30");

        fireEvent.change(screen.getByLabelText(/^Username \*$/), {
            target: { value: "valid-user" },
        });
        fireEvent.change(firstNameInput, { target: { value: "f".repeat(31) } });
        fireEvent.change(lastNameInput, { target: { value: "l".repeat(31) } });
        fireEvent.click(screen.getByRole("button", { name: "Create User" }));

        expect(
            screen.getByText("First name must be at most 30 characters.")
        ).toBeInTheDocument();
        expect(
            screen.getByText("Last name must be at most 30 characters.")
        ).toBeInTheDocument();
    });

    it("confirms user deletion before removing the user from the table", async () => {
        server.use(
            http.get(API_ENDPOINTS.USERS, () =>
                HttpResponse.json([{ ...sampleAna, id: 44, email: "" }])
            )
        );
        render(<Users />, { wrapper: AuthProvider });

        const row = await screen.findByRole("row", { name: "View Ana Dev" });
        fireEvent.click(screen.getByRole("button", { name: "Delete ana" }));

        expect(
            screen.getByText(
                (_, element) =>
                    element?.tagName === "P" &&
                    element.textContent?.replace(/\s+/g, " ").trim() ===
                    "Are you sure you want to delete ana?"
            )
        ).toBeInTheDocument();
        expect(row).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(row).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Delete ana" }));
        fireEvent.click(
            screen.getByRole("button", { name: /^Delete$/ })
        );

        await waitFor(() => {
            expect(
                screen.queryByRole("row", { name: "View Ana Dev" })
            ).not.toBeInTheDocument();
        });
    });

    it("loads existing absences for the selected user", async () => {
        server.use(
            http.get(API_ENDPOINTS.USERS, () =>
                HttpResponse.json([sampleAna])
            ),
            http.get("/api/users/:userId/absences/", () =>
                HttpResponse.json([
                    {
                        id: 31,
                        user: 21,
                        start_date: dateOffset(3),
                        end_date: dateOffset(4),
                        reason: "Holiday",
                        hours: null,
                    },
                ])
            )
        );
        render(<Users />, { wrapper: AuthProvider });

        fireEvent.click(await screen.findByRole("row", { name: "View Ana Dev" }));

        expect(await screen.findByText("Unavailability (1)")).toBeInTheDocument();
        expect(screen.getByText("Holiday")).toBeInTheDocument();
        const dialog = screen.getByRole("dialog");
        expect(within(dialog).queryByText("User ID")).not.toBeInTheDocument();
        expect(within(dialog).getByText("ana")).toBeInTheDocument();
        expect(within(dialog).getByText("Ana", { selector: "p" })).toBeInTheDocument();
        expect(within(dialog).getByText("Dev", { selector: "p" })).toBeInTheDocument();
        expect(within(dialog).getByText("ana@example.com")).toBeInTheDocument();
    });

    it("returns to the selected user's details when Manage Unavailability closes", async () => {
        await renderUsers();

        fillCreateUser("ada", "Ada");
        await screen.findByText("Ada");
        await openUserDetails("Ada");
        const userDetailsDialog = screen.getByRole("dialog");
        expect(userDetailsDialog).not.toHaveClass(modalStyles.fixedLayout);
        expect(within(userDetailsDialog).queryByText("VIEW USER")).not.toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("button", { name: "Manage Unavailability" })
        );

        expect(
            screen.getByRole("heading", { name: "Manage Unavailability" })
        ).toBeInTheDocument();

        const dialogs = screen.getAllByRole("dialog");
        fireEvent.click(dialogs[dialogs.length - 1].parentElement!);

        expect(
            screen.queryByRole("heading", { name: "Manage Unavailability" })
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "View User" })
        ).toBeInTheDocument();
        expect(
            within(screen.getByRole("dialog")).getByText("Ada", { selector: "p" })
        ).toBeInTheDocument();
    });

    it("enforces 30 chars limit on first name and last name when editing a user", async () => {
        server.use(
            http.get(API_ENDPOINTS.USERS, () => HttpResponse.json([sampleAna]))
        );
        render(<Users />, { wrapper: AuthProvider });

        await openUserDetails("Ana Dev");
        fireEvent.click(screen.getByRole("button", { name: "Edit User" }));

        const firstNameInput = screen.getByLabelText("First name");
        const lastNameInput = screen.getByLabelText("Last name");

        expect(firstNameInput).toHaveAttribute("maxLength", "30");
        expect(lastNameInput).toHaveAttribute("maxLength", "30");

        fireEvent.change(firstNameInput, { target: { value: "f".repeat(31) } });
        fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

        expect(screen.getByRole("alert")).toHaveTextContent(
            "First name and last name must be at most 30 characters."
        );

        fireEvent.change(firstNameInput, { target: { value: "Ana" } });
        fireEvent.change(lastNameInput, { target: { value: "l".repeat(31) } });
        fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

        expect(screen.getByRole("alert")).toHaveTextContent(
            "First name and last name must be at most 30 characters."
        );
    });

    it("returns to the users list when Edit User closes", async () => {
        await renderUsers();

        fillCreateUser("ada", "Ada");
        await screen.findByText("Ada");
        await openUserDetails("Ada");
        fireEvent.click(screen.getByRole("button", { name: "Edit User" }));

        expect(screen.getByRole("heading", { name: "Edit User" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        expect(
            screen.queryByRole("heading", { name: "Edit User" })
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "View User" })
        ).toBeInTheDocument();
        expect(
            within(screen.getByRole("dialog")).getByText("Ada", { selector: "p" })
        ).toBeInTheDocument();
    });

    it("searches users by name or role and clears the search", async () => {
        await renderUsers();

        fillCreateUser("ada", "Ada Lovelace");
        await screen.findByText("Ada Lovelace");
        fillCreateUser("grace", "Grace Hopper");
        await screen.findByText("Grace Hopper");

        const searchInput = screen.getByRole("textbox", {
            name: "Search users",
        });
        const roleFilter = screen.getByLabelText("Role");

        fireEvent.change(roleFilter, {
            target: { value: UserRole.ENGINEERING_MANAGER },
        });
        expect(
            screen.getByText("No users match these filters.")
        ).toBeInTheDocument();

        fireEvent.change(roleFilter, { target: { value: "" } });

        fireEvent.change(searchInput, { target: { value: "developer" } });
        expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
        expect(screen.getByText("Grace Hopper")).toBeInTheDocument();

        fireEvent.change(searchInput, { target: { value: "ada" } });
        expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
        expect(screen.queryByText("Grace Hopper")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
        expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
        expect(screen.getByText("Grace Hopper")).toBeInTheDocument();
    });

    it("adds multiple upcoming unavailability periods and removes a selected period", async () => {
        const consoleLog = vi.spyOn(console, "log").mockImplementation(() => { });
        await renderUsers();

        fillCreateUser("ada", "Ada Lovelace");
        await screen.findByText("Ada Lovelace");
        await openUserDetails("Ada Lovelace");
        fireEvent.click(
            screen.getByRole("button", { name: "Manage Unavailability" })
        );

        const firstStart = dateOffset(2);
        const firstEnd = dateOffset(4);
        fireEvent.change(screen.getByLabelText(/^Start date/), {
            target: { value: firstStart },
        });
        fireEvent.change(screen.getByLabelText(/^End date/), {
            target: { value: firstEnd },
        });
        fireEvent.click(screen.getByRole("button", { name: "+ Add Period" }));
        await screen.findByText("Existing Periods (1)");

        const secondStart = dateOffset(8);
        const secondEnd = dateOffset(10);
        fireEvent.change(screen.getByLabelText(/^Start date/), {
            target: { value: secondStart },
        });
        fireEvent.change(screen.getByLabelText(/^End date/), {
            target: { value: secondEnd },
        });
        fireEvent.click(screen.getByRole("button", { name: "+ Add Period" }));
        await screen.findByText("Existing Periods (2)");

        const dialogs = screen.getAllByRole("dialog");
        fireEvent.click(dialogs[dialogs.length - 1].parentElement!);

        expect(
            screen.getByRole("button", {
                name: `Remove unavailability ${firstStart} to ${firstEnd}`,
            })
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", {
                name: `Remove unavailability ${secondStart} to ${secondEnd}`,
            })
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: `Remove unavailability ${firstStart} to ${firstEnd}`,
            })
        );

        await waitFor(() => {
            expect(
                screen.queryByRole("button", {
                    name: `Remove unavailability ${firstStart} to ${firstEnd}`,
                })
            ).not.toBeInTheDocument();
        });
        expect(
            screen.getByRole("button", {
                name: `Remove unavailability ${secondStart} to ${secondEnd}`,
            })
        ).toBeInTheDocument();
        expect(consoleLog).toHaveBeenLastCalledWith(
            "User unavailability periods:",
            [{
                id: 2,
                startDate: secondStart,
                endDate: secondEnd,
                reason: "",
                hours: null,
            }]
        );
        consoleLog.mockRestore();
    });
});
