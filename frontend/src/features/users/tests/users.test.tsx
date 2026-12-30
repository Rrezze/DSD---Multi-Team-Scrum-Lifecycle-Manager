import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import modalStyles from "../../../components/modal/Modal.module.css";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it } from "vitest";
import { delay, http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import { UserRole, type ApiAbsence } from "../usersTypes";
import { AuthProvider } from "../../authentication/authContext";
import { saveSessionUser } from "../../authentication/authenticationSession";
import { loginUser } from "../../authentication/tests/authentication.fixtures";
import Users from "../users";
import { createUsersHandlers, listUsers } from "./users.handlers";
import {
    existingUser,
    existingUserAbsence,
    sampleAna,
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

// Opening Manage Unavailability loads the periods again, so wait for it.
async function openManageUnavailability() {
    fireEvent.click(
        screen.getByRole("button", { name: "Manage Unavailability" })
    );
    await screen.findByRole("heading", { name: "Manage Unavailability" });
}

function dateOffset(offset: number) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

describe("Users", () => {
    it("shows the loading spinner while the users load", async () => {
        // Slow response, then the usual handler answers.
        server.use(http.get(API_ENDPOINTS.USERS, async () => { await delay(600); }));
        render(<Users />, { wrapper: AuthProvider });

        expect(await screen.findByText("Loading users...")).toBeInTheDocument();
        await waitFor(() =>
            expect(screen.queryByText("Loading users...")).not.toBeInTheDocument()
        );
        expect(screen.getByText("No users have been added yet.")).toBeInTheDocument();
    });
    
    it("lets the PO view users and their absences but not change them", async () => {
        saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
        server.use(
            ...listUsers([sampleAna]),
            // the modal loads all periods of the user, past ones too
            http.get("/api/users/:userId/absences/", () =>
                HttpResponse.json([{
                    id: 31, user: 21, start_date: dateOffset(3), end_date: dateOffset(4),
                    reason: "Holiday", hours: null,
                }])
            )
        );
        render(<Users />, { wrapper: AuthProvider });

        const row = await screen.findByRole("row", { name: "View Ana Dev" });
        expect(screen.getByRole("heading", { name: "Users" })).toBeVisible();
        expect(screen.queryByRole("button", { name: "+ Create User" })).toBeNull();
        expect(screen.queryByRole("columnheader", { name: "ACTIONS" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Delete ana" })).toBeNull();

        fireEvent.click(row);
        expect(await screen.findByText("Holiday")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Edit User" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Manage Unavailability" })).toBeNull();
        expect(screen.queryByRole("button", { name: /^Remove unavailability/ })).toBeNull();
    });

    it("hides Delete for the default accounts and the logged-in user", async () => {
        saveSessionUser({ ...loginUser, id: 7, username: "boss", role: "ENGINEERING_MANAGER" });
        server.use(
            ...listUsers([
                    { ...sampleAna, id: 1, username: "po", first_name: "Default", last_name: "PO" },
                    { ...sampleAna, id: 2, username: "em", first_name: "Default", last_name: "EM" },
                    { ...sampleAna, id: 3, username: "admin", first_name: "Default", last_name: "Admin", role: UserRole.ADMIN },
                    { ...sampleAna, id: 7, username: "boss", first_name: "The", last_name: "Boss" },
                    { ...sampleAna, id: 8, username: "ana" },
                ])
        );
        render(<Users />, { wrapper: AuthProvider });

        await screen.findByRole("row", { name: "View Ana Dev" });
        expect(screen.getByRole("columnheader", { name: "ACTIONS" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Delete ana" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Delete po" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Delete em" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Delete admin" })).toBeNull();
        expect(screen.getByRole("row", { name: "View Default Admin" })).toHaveTextContent("Admin");
        expect(screen.queryByRole("button", { name: "Delete boss" })).toBeNull();
    });

    it("loads users from the API, creates a user, shows its details, and allows editing", async () => {
        server.use(
            ...listUsers([existingUser]),
            http.get(API_ENDPOINTS.ABSENCES, () =>
                HttpResponse.json([{
                    ...existingUserAbsence,
                    start_date: dateOffset(3),
                    end_date: dateOffset(4),
                }])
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
            ...listUsers([
                    {
                        ...sampleAna,
                        id: 99,
                        username: maxUsername,
                        first_name: maxFirstName,
                        last_name: maxLastName,
                    },
                ])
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

    it("counts only upcoming periods in the table and shows partial days in hours", async () => {
        const requests: string[] = [];
        server.use(
            ...listUsers([sampleAna, existingUser]),
            http.get(API_ENDPOINTS.ABSENCES, ({ request }) => {
                requests.push(new URL(request.url).search);
                return HttpResponse.json([
                    { id: 1, user: 21, start_date: dateOffset(-10), end_date: dateOffset(-5), reason: "", hours: null },
                    { id: 2, user: 21, start_date: dateOffset(2), end_date: dateOffset(8), reason: "", hours: null },
                    { id: 3, user: 21, start_date: dateOffset(10), end_date: dateOffset(10), reason: "", hours: 4 },
                ]);
            })
        );
        render(<Users />, { wrapper: AuthProvider });

        expect(
            await screen.findByRole("row", { name: "View Ana Dev" })
        ).toHaveTextContent("2 periods (7 days, 4 hours)");
        expect(
            screen.getByRole("row", { name: "View Existing User" })
        ).toHaveTextContent("—");
        // all absences come from one request
        // only the ones that haven't ended yet are asked for
        expect(requests).toEqual([`?users=21,12&from=${dateOffset(0)}`]);
    });

    it("sorts users by ascending ID without showing the ID column", async () => {
        server.use(
            ...listUsers([
                    { ...sampleAna, id: 10, username: "high-id", first_name: "High", last_name: "ID" },
                    { ...sampleAna, id: 2, username: "low-id", first_name: "Low", last_name: "ID" },
                ])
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
            ...listUsers([{ ...sampleAna, id: 44, email: "" }])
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
            ...listUsers([sampleAna]),
            // the modal loads all periods of the user, past ones too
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
                    {
                        id: 30,
                        user: 21,
                        start_date: dateOffset(-6),
                        end_date: dateOffset(-5),
                        reason: "Sick",
                        hours: null,
                    },
                ])
            )
        );
        render(<Users />, { wrapper: AuthProvider });

        fireEvent.click(await screen.findByRole("row", { name: "View Ana Dev" }));

        expect(await screen.findByText("Future (1)")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Unavailabilities" })).toBeInTheDocument();
        expect(screen.getByText("Holiday")).toBeInTheDocument();
        // past periods are still listed so they can be deleted
        expect(screen.getByText("Past (1)")).toBeInTheDocument();
        expect(screen.getByText("Sick")).toBeInTheDocument();
        // deleting is done in Manage Unavailability, not in this list
        expect(
            screen.queryByRole("button", { name: /^Remove unavailability/ })
        ).toBeNull();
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
        await openManageUnavailability();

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
            ...listUsers([sampleAna])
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

    it("searches and filters users through the backend", async () => {
        const searches: string[] = [];
        const onRequest = ({ request }: { request: Request }) => {
            const url = new URL(request.url);
            if (url.pathname === API_ENDPOINTS.USERS) searches.push(url.search);
        };
        server.events.on("request:start", onRequest);

        await renderUsers();
        fillCreateUser("ada", "Ada Lovelace");
        await screen.findByText("Ada Lovelace");
        fillCreateUser("grace", "Grace Hopper");
        await screen.findByText("Grace Hopper");

        const searchInput = screen.getByRole("textbox", { name: "Search users" });
        const roleFilter = screen.getByLabelText("Role");

        fireEvent.change(roleFilter, {
            target: { value: UserRole.ENGINEERING_MANAGER },
        });
        expect(
            await screen.findByText("No users match these filters.")
        ).toBeInTheDocument();
        expect(screen.getByText("Total members").nextSibling).toHaveTextContent("2");

        fireEvent.change(roleFilter, { target: { value: "" } });
        await screen.findByText("Grace Hopper");

        fireEvent.change(searchInput, { target: { value: "ada" } });
        await waitFor(() => {
            expect(screen.queryByText("Grace Hopper")).not.toBeInTheDocument();
        });
        expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
        expect(await screen.findByText("Grace Hopper")).toBeInTheDocument();
        expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();

        server.events.removeListener("request:start", onRequest);
        expect(searches).toContain("?role=ENGINEERING_MANAGER");
        expect(searches).toContain("?search=ada");
    });

    it("loads the user from the backend when the row is clicked", async () => {
        let detailRequests = 0;
        let failNext = true;
        server.use(
            http.get(API_ENDPOINTS.USERS, () => HttpResponse.json([sampleAna])),
            http.get("/api/users/:userId/", () => {
                detailRequests += 1;
                if (failNext) {
                    failNext = false;
                    return HttpResponse.json({ detail: "Server error." }, { status: 500 });
                }
                return HttpResponse.json({ ...sampleAna, email: "ana.new@example.com" });
            })
        );
        render(<Users />, { wrapper: AuthProvider });

        fireEvent.click(await screen.findByRole("row", { name: "View Ana Dev" }));
        const dialog = await screen.findByRole("dialog");
        const alert = await within(dialog).findByRole("alert");
        expect(alert).toHaveTextContent("Server error.");
        expect(screen.getByRole("button", { name: "Edit User" })).toBeDisabled();

        fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
        expect(await within(dialog).findByText("ana.new@example.com")).toBeInTheDocument();
        expect(detailRequests).toBe(2);
    });

    it("loads the periods again every time Manage Unavailability is opened", async () => {
        let absences: ApiAbsence[] = [];
        let requests = 0;
        server.use(
            ...listUsers([sampleAna]),
            http.get("/api/users/:userId/absences/", () => {
                requests += 1;
                return HttpResponse.json(absences);
            })
        );
        render(<Users />, { wrapper: AuthProvider });
        await openUserDetails("Ana Dev");
        expect(requests).toBe(1);

        // someone else adds a period while the user is open
        absences = [{
            id: 50, user: 21, start_date: dateOffset(5), end_date: dateOffset(6),
            reason: "Conference", hours: null,
        }];
        await openManageUnavailability();
        expect(await screen.findByText("Existing Periods (1)")).toBeInTheDocument();
        expect(requests).toBe(2);

        const dialogs = screen.getAllByRole("dialog");
        fireEvent.click(dialogs[dialogs.length - 1].parentElement!);
        await openManageUnavailability();
        expect(requests).toBe(3);
    });

    it("counts 8 hours of partial days as one full day in the table", async () => {
        server.use(
            ...listUsers([sampleAna]),
            http.get(API_ENDPOINTS.ABSENCES, () =>
                HttpResponse.json([
                    { id: 1, user: 21, start_date: dateOffset(2), end_date: dateOffset(7), reason: "", hours: null },
                    { id: 2, user: 21, start_date: dateOffset(9), end_date: dateOffset(9), reason: "", hours: 8 },
                    { id: 3, user: 21, start_date: dateOffset(10), end_date: dateOffset(10), reason: "", hours: 8 },
                    { id: 4, user: 21, start_date: dateOffset(11), end_date: dateOffset(11), reason: "", hours: 8 },
                    { id: 5, user: 21, start_date: dateOffset(12), end_date: dateOffset(12), reason: "", hours: 4 },
                ])
            )
        );
        render(<Users />, { wrapper: AuthProvider });

        // 6 days + 3 x 8 hours + 4 hours
        expect(
            await screen.findByRole("row", { name: "View Ana Dev" })
        ).toHaveTextContent("5 periods (9 days, 4 hours)");
    });

    it("adds multiple upcoming unavailability periods and removes a selected period", async () => {
        await renderUsers();

        fillCreateUser("ada", "Ada Lovelace");
        await screen.findByText("Ada Lovelace");
        await openUserDetails("Ada Lovelace");
        await openManageUnavailability();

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

        fireEvent.click(
            screen.getByRole("button", {
                name: `Delete unavailability ${firstStart} to ${firstEnd}`,
            })
        );
        await screen.findByText("Existing Periods (1)");
        expect(
            screen.queryByRole("button", {
                name: `Delete unavailability ${firstStart} to ${firstEnd}`,
            })
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", {
                name: `Delete unavailability ${secondStart} to ${secondEnd}`,
            })
        ).toBeInTheDocument();

        const dialogs = screen.getAllByRole("dialog");
        fireEvent.click(dialogs[dialogs.length - 1].parentElement!);
        expect(await screen.findByText("Future (1)")).toBeInTheDocument();
    });

    it("goes back to adding a period when the edited one is deleted or editing is cancelled", async () => {
        await renderUsers();

        fillCreateUser("ada", "Ada Lovelace");
        await screen.findByText("Ada Lovelace");
        await openUserDetails("Ada Lovelace");
        await openManageUnavailability();

        const start = dateOffset(2);
        const end = dateOffset(4);
        fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: start } });
        fireEvent.change(screen.getByLabelText(/^End date/), { target: { value: end } });
        fireEvent.click(screen.getByRole("button", { name: "+ Add Period" }));
        await screen.findByText("Existing Periods (1)");

        // Cancel editing
        fireEvent.click(screen.getByRole("button", { name: `Edit unavailability ${start} to ${end}` }));
        expect(screen.getByRole("heading", { name: "Edit Unavailability" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(screen.getByRole("heading", { name: "Add Unavailability" })).toBeInTheDocument();
        expect(screen.getByLabelText(/^Start date/)).toHaveValue("");

        // Delete the period that is being edited
        fireEvent.click(screen.getByRole("button", { name: `Edit unavailability ${start} to ${end}` }));
        fireEvent.click(screen.getByRole("button", { name: `Delete unavailability ${start} to ${end}` }));
        await screen.findByText("Existing Periods (0)");
        expect(screen.getByRole("heading", { name: "Add Unavailability" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "+ Add Period" })).toBeInTheDocument();
        expect(screen.getByLabelText(/^Start date/)).toHaveValue("");
    });

    it("checks username and email in the form before sending them", async () => {
        await renderUsers();
        fireEvent.click(screen.getByRole("button", { name: "+ Create User" }));
        fireEvent.change(screen.getByLabelText(/^Username \*$/), { target: { value: "ana-dev" } });
        fireEvent.change(screen.getByLabelText("Email"), { target: { value: "not-an-email" } });
        fireEvent.click(screen.getByRole("button", { name: "Create User" }));

        expect(
            screen.getByText("Username can only contain letters, numbers, dots and underscores.")
        ).toBeInTheDocument();
        expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
        expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("shows backend errors under the right field instead of a toast", async () => {
        await renderUsers();
        server.use(
            http.post(API_ENDPOINTS.USERS, () =>
                HttpResponse.json(
                    {
                        username: ["A user with that username already exists."],
                        email: ["A user with that email already exists."],
                    },
                    { status: 400 }
                )
            )
        );
        fireEvent.click(screen.getByRole("button", { name: "+ Create User" }));
        fireEvent.change(screen.getByLabelText(/^Username \*$/), { target: { value: "ana" } });
        fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ana@example.com" } });
        fireEvent.click(screen.getByRole("button", { name: "Create User" }));

        const dialog = screen.getByRole("dialog");
        expect(
            await within(dialog).findByText("A user with that username already exists.")
        ).toBeInTheDocument();
        expect(within(dialog).getByText("A user with that email already exists.")).toBeInTheDocument();
        expect(screen.getByLabelText(/^Username \*$/)).toHaveAttribute("aria-invalid", "true");
    });

    it("saves reason and hours for a one-day absence and shows overlap errors in the form", async () => {
        await renderUsers();

        fillCreateUser("ada", "Ada Lovelace");
        await screen.findByText("Ada Lovelace");
        await openUserDetails("Ada Lovelace");
        await openManageUnavailability();

        const day = dateOffset(3);
        expect(screen.queryByLabelText("Hours")).toBeNull();
        fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: day } });
        fireEvent.change(screen.getByLabelText(/^End date/), { target: { value: day } });
        fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Doctor appointment" } });

        // hours only for a one-day absence, and between 1 and 8
        fireEvent.change(screen.getByLabelText("Hours"), { target: { value: "9" } });
        fireEvent.click(screen.getByRole("button", { name: "+ Add Period" }));
        expect(
            screen.getByText("Hours must be a whole number between 1 and 8.")
        ).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText("Hours"), { target: { value: "4" } });
        fireEvent.click(screen.getByRole("button", { name: "+ Add Period" }));
        await screen.findByText("Existing Periods (1)");
        expect(screen.getAllByText("Doctor appointment").length).toBeGreaterThan(0);
        expect(screen.getAllByText("4 hours").length).toBeGreaterThan(0);

        server.use(
            http.post("/api/users/:userId/absences/", () =>
                HttpResponse.json(
                    { non_field_errors: ["This user already has an absence in this period."] },
                    { status: 400 }
                )
            )
        );
        fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: day } });
        fireEvent.change(screen.getByLabelText(/^End date/), { target: { value: day } });
        fireEvent.click(screen.getByRole("button", { name: "+ Add Period" }));
        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent("This user already has an absence in this period.");
        expect(screen.getByRole("heading", { name: "Add Unavailability" })).toBeInTheDocument();
    });
});
