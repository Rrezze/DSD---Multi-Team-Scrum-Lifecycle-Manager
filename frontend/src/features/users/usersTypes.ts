export enum UserRole {
    ADMIN = "ADMIN",
    PRODUCT_OWNER = "PRODUCT_OWNER",
    DEVELOPER = "DEVELOPER",
    ENGINEERING_MANAGER = "ENGINEERING_MANAGER",
}

export const USER_ROLE_OPTIONS = [
    { value: UserRole.ADMIN, label: "Admin" },
    { value: UserRole.PRODUCT_OWNER, label: "Product Owner" },
    { value: UserRole.DEVELOPER, label: "Developer" },
    { value: UserRole.ENGINEERING_MANAGER, label: "Engineering Manager" },
] as const;

export interface ApiUser {
    id: number;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    role: UserRole;
    is_active: boolean;
}

export type CreateUserPayload = Omit<ApiUser, "id" | "is_active" | "role"> & {
    role?: UserRole;
};

export type UpdateUserPayload = Pick<
    ApiUser,
    "first_name" | "last_name" | "email"
>;

export interface ApiAbsence {
    id: number;
    user: number;
    start_date: string;
    end_date: string;
    reason: string;
    hours: number | null;
}

export interface CreateAbsencePayload {
    start_date: string;
    end_date: string;
    reason?: string;
    hours?: number | null;
}

export type UpdateAbsencePayload = Partial<CreateAbsencePayload>;

export function toUnavailabilityPeriod(
    absence: ApiAbsence
): UnavailabilityPeriod {
    return {
        id: absence.id,
        startDate: absence.start_date,
        endDate: absence.end_date,
        reason: absence.reason,
        hours: absence.hours,
    };
}

export function getUserName(apiUser: ApiUser) {
    const name = [apiUser.first_name, apiUser.last_name]
        .filter(Boolean)
        .join(" ");
    return name || apiUser.username;
}

export function toUser(apiUser: ApiUser): User {
    return {
        ...apiUser,
        name: getUserName(apiUser),
        unavailabilities: [],
        unavailabilitiesLoaded: false,
        upcomingLoaded: false,
    };
}

export function getUserRoleLabel(role: UserRole) {
    const option = USER_ROLE_OPTIONS.find(
        (roleOption) => roleOption.value === role
    );

    if (!option) {
        throw new Error(`Unknown user role: ${role}`);
    }

    return option.label;
}

export interface User {
    id: number;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    is_active: boolean;
    name: string;
    role: UserRole;
    unavailabilities: UnavailabilityPeriod[];
    // true when all periods are loaded, upcomingLoaded when only the
    // current and upcoming ones are (that is all the table needs)
    unavailabilitiesLoaded: boolean;
    upcomingLoaded: boolean;
}

export interface UnavailabilityPeriod {
    id: number;
    startDate: string;
    endDate: string;
    reason: string;
    hours: number | null;
}

// Default accounts created by the backend; they can't be deleted.
export const DEFAULT_ACCOUNT_USERNAMES = ["po", "em", "admin"];

export function getLocalDateValue(date: Date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

// A period is upcoming until its last day has passed.
export function isUpcomingPeriod(period: UnavailabilityPeriod, today: string) {
    return period.endDate >= today;
}

// The default accounts and the logged-in user can't be deleted.
export function canDeleteUser(
    user: { id: number; username: string },
    currentUserId: number | null
) {
    return !DEFAULT_ACCOUNT_USERNAMES.includes(user.username) && user.id !== currentUserId;
}

// Same rules as the backend, checked before the form is sent.
export const USERNAME_PATTERN = /^[A-Za-z0-9._]+$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_ABSENCE_REASON_LENGTH = 200;
export const MAX_ABSENCE_HOURS = 8;
