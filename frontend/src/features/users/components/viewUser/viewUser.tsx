import { useEffect, useState, type FormEvent } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import EditUser from "../editUser/editUser";
import {
    ApiFieldsError,
    createUserAbsence,
    deleteUserAbsence,
    getUser,
    getUserAbsences,
    updateUserAbsence,
} from "../../usersApi";
import {
    canDeleteUser,
    getLocalDateValue,
    getUserRoleLabel,
    isUpcomingPeriod,
    MAX_ABSENCE_HOURS,
    MAX_ABSENCE_REASON_LENGTH,
    toUnavailabilityPeriod,
    UserRole,
    type ApiAbsence,
    type ApiUser,
    type UnavailabilityPeriod,
    type UpdateAbsencePayload,
    type User,
} from "../../usersTypes";
import styles from "./viewUser.module.css";
import { CalendarIcon, EditIcon, TrashIcon } from "../../../../components/icons/Icons";
import DeleteUser from "../deleteUser/deleteUser";
import useDelayedFlag from "../../../../hooks/useDelayedFlag";

interface ViewUserProps {
    user: User | null;
    canManageUsers: boolean;
    // Manage Unavailability without editing/deleting the user, e.g. the
    // Scrum Master for their team. Defaults to canManageUsers.
    canManageUnavailability?: boolean;
    currentUserId: number | null;
    onClose: () => void;
    onUserChange: (user: User) => void;
    onUserDetailsLoaded: (apiUser: ApiUser) => void;
    onUserDelete: (userId: number) => void;
}

type UnavailabilityErrors = Partial<
    Record<"startDate" | "endDate" | "reason" | "hours", string>
>;

// Backend field names to the form fields they belong to.
const ABSENCE_API_FIELDS: Record<string, keyof UnavailabilityErrors> = {
    start_date: "startDate",
    end_date: "endDate",
    reason: "reason",
    hours: "hours",
};

function formatDate(date: string) {
    return new Date(`${date}T00:00:00`).toLocaleDateString();
}

function getPeriodDays(startDate: string, endDate: string) {
    const start = new Date(`${startDate}T00:00:00`).getTime();
    const end = new Date(`${endDate}T00:00:00`).getTime();
    return Math.round((end - start) / 86_400_000) + 1;
}

function getPeriodDuration(period: UnavailabilityPeriod) {
    if (period.hours !== null) {
        return `${period.hours} ${period.hours === 1 ? "hour" : "hours"}`;
    }
    const days = getPeriodDays(period.startDate, period.endDate);
    return `${days} ${days === 1 ? "day" : "days"}`;
}

const roleClassNames: Record<UserRole, string> = {
    [UserRole.PRODUCT_OWNER]: "productOwner",
    [UserRole.DEVELOPER]: "developer",
    [UserRole.ENGINEERING_MANAGER]: "engineeringManager",
};

export default function ViewUser({
    user,
    canManageUsers,
    canManageUnavailability = canManageUsers,
    currentUserId,
    onClose,
    onUserChange,
    onUserDetailsLoaded,
    onUserDelete,
}: ViewUserProps) {
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [reason, setReason] = useState("");
    const [hours, setHours] = useState("");
    const [errors, setErrors] = useState<UnavailabilityErrors>({});
    const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
    const [isEditUserOpen, setIsEditUserOpen] = useState(false);
    const [editingPeriodId, setEditingPeriodId] = useState<number | null>(null);
    const [isLoadingAbsences, setIsLoadingAbsences] = useState(false);
    // Also true before the first request starts, so "No upcoming
    // unavailability periods." doesn't flash for a moment.
    const isAbsencesPending = isLoadingAbsences || user?.unavailabilitiesLoaded === false;
    const showAbsencesLoading = useDelayedFlag(isAbsencesPending);
    const [absenceFetchError, setAbsenceFetchError] = useState("");
    const [absenceActionError, setAbsenceActionError] = useState("");
    const [absenceRetryCount, setAbsenceRetryCount] = useState(0);
    const [isSubmittingAbsence, setIsSubmittingAbsence] = useState(false);
    const [deletingAbsenceId, setDeletingAbsenceId] = useState<number | null>(null);
    const [isLoadingDetails, setIsLoadingDetails] = useState(false);
    // Loading texts only show when loading is slow, so opening a user
    // doesn't flash them.
    const showDetailsLoading = useDelayedFlag(isLoadingDetails);
    const [detailsError, setDetailsError] = useState("");
    const [detailsRetryCount, setDetailsRetryCount] = useState(0);
    const today = getLocalDateValue();

    useEffect(() => {
        setStartDate("");
        setEndDate("");
        setReason("");
        setHours("");
        setErrors({});
        setIsUpdateModalOpen(false);
        setIsEditUserOpen(false);
        setEditingPeriodId(null);
        setAbsenceFetchError("");
        setAbsenceActionError("");
    }, [user?.id]);

    // The details always come from GET /api/users/:id/ when a user is opened.
    useEffect(() => {
        if (!user) return;

        let isActive = true;
        setIsLoadingDetails(true);
        setDetailsError("");

        void getUser(user.id)
            .then((apiUser) => {
                if (isActive) onUserDetailsLoaded(apiUser);
            })
            .catch((error: unknown) => {
                if (!isActive) return;
                setDetailsError(
                    error instanceof Error
                        ? error.message
                        : "Failed to load the user."
                );
            })
            .finally(() => {
                if (isActive) setIsLoadingDetails(false);
            });

        return () => {
            isActive = false;
        };
    }, [user?.id, detailsRetryCount]);

    useEffect(() => {
        if (!user || user.unavailabilitiesLoaded) return;

        let isActive = true;
        setIsLoadingAbsences(true);
        setAbsenceFetchError("");

        void getUserAbsences(user.id)
            .then((absences) => {
                if (!isActive) return;
                onUserChange({
                    ...user,
                    unavailabilities: absences.map(toUnavailabilityPeriod),
                    unavailabilitiesLoaded: true,
                });
            })
            .catch((error: unknown) => {
                if (!isActive) return;
                setAbsenceFetchError(
                    error instanceof Error
                        ? error.message
                        : "Failed to load user absences."
                );
            })
            .finally(() => {
                if (isActive) setIsLoadingAbsences(false);
            });

        return () => {
            isActive = false;
        };
    }, [user?.id, user?.unavailabilitiesLoaded, absenceRetryCount]);

    const resetPeriodForm = () => {
        setEditingPeriodId(null);
        setStartDate("");
        setEndDate("");
        setReason("");
        setHours("");
        setErrors({});
        setAbsenceActionError("");
    };

    const handleRemoveUnavailability = async (periodId: number) => {
        if (!user || deletingAbsenceId !== null) return;

        setDeletingAbsenceId(periodId);
        setAbsenceActionError("");
        try {
            await deleteUserAbsence(periodId);
            const updatedPeriods = user.unavailabilities.filter(
                (period) => period.id !== periodId
            );
            onUserChange({ ...user, unavailabilities: updatedPeriods });
            // The period being edited is gone, so go back to adding a new one.
            if (periodId === editingPeriodId) {
                resetPeriodForm();
            }
        } catch (error) {
            setAbsenceActionError(
                error instanceof Error
                    ? error.message
                    : "Failed to remove the absence."
            );
        } finally {
            setDeletingAbsenceId(null);
        }
    };

    const handleAddUnavailability = async (
        event: FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();

        const nextErrors: UnavailabilityErrors = {};

        if (!startDate) {
            nextErrors.startDate = "Start date is required.";
        } else if (editingPeriodId === null && startDate < today) {
            nextErrors.startDate = "Start date must be today or later.";
        }

        if (!endDate) {
            nextErrors.endDate = "End date is required.";
        } else if (startDate && endDate < startDate) {
            nextErrors.endDate = "End date must be on or after the start date.";
        }

        if (reason.trim().length > MAX_ABSENCE_REASON_LENGTH) {
            nextErrors.reason = `Reason must be at most ${MAX_ABSENCE_REASON_LENGTH} characters.`;
        }

        // Hours are only for a one-day absence; empty means the whole day.
        const isOneDay = Boolean(startDate) && startDate === endDate;
        const hoursValue = isOneDay && hours.trim() ? Number(hours) : null;
        if (
            hoursValue !== null &&
            (!Number.isInteger(hoursValue) || hoursValue < 1 || hoursValue > MAX_ABSENCE_HOURS)
        ) {
            nextErrors.hours = `Hours must be a whole number between 1 and ${MAX_ABSENCE_HOURS}.`;
        }

        setErrors(nextErrors);
        if (
            Object.keys(nextErrors).length > 0 ||
            !user ||
            isSubmittingAbsence ||
            !user.unavailabilitiesLoaded
        ) return;

        setIsSubmittingAbsence(true);
        setAbsenceActionError("");
        try {
            let savedAbsence: ApiAbsence;
            if (editingPeriodId === null) {
                savedAbsence = await createUserAbsence(user.id, {
                    start_date: startDate,
                    end_date: endDate,
                    reason: reason.trim(),
                    hours: hoursValue,
                });
            } else {
                const existing = user.unavailabilities.find(
                    (period) => period.id === editingPeriodId
                );
                if (!existing) {
                    throw new Error("The absence being edited could not be found.");
                }

                const replacement: UpdateAbsencePayload = {
                    start_date: startDate,
                    end_date: endDate,
                    reason: reason.trim(),
                    hours: hoursValue,
                };
                savedAbsence = await updateUserAbsence(existing.id, replacement);
            }

            const savedPeriod = toUnavailabilityPeriod(savedAbsence);
            const updatedPeriods = editingPeriodId === null
                ? [...user.unavailabilities, savedPeriod]
                : user.unavailabilities.map((period) =>
                    period.id === editingPeriodId ? savedPeriod : period
                );
            onUserChange({
                ...user,
                unavailabilities: updatedPeriods,
                unavailabilitiesLoaded: true,
            });
            resetPeriodForm();
        } catch (error) {
            // Field errors go under their input, anything else under the form.
            const fieldErrors: UnavailabilityErrors = {};
            if (error instanceof ApiFieldsError) {
                for (const [field, message] of Object.entries(error.fieldErrors)) {
                    const formField = ABSENCE_API_FIELDS[field];
                    if (formField) fieldErrors[formField] = message;
                }
            }
            if (Object.keys(fieldErrors).length > 0) {
                setErrors(fieldErrors);
            } else {
                setAbsenceActionError(
                    error instanceof Error ? error.message : "Failed to save the absence."
                );
            }
        } finally {
            setIsSubmittingAbsence(false);
        }
    };

    const sortedPeriods = [...(user?.unavailabilities ?? [])].sort((first, second) =>
        first.startDate.localeCompare(second.startDate)
    );
    const upcomingPeriods = sortedPeriods.filter((period) => isUpcomingPeriod(period, today));
    // Past periods are still shown, so they can be checked and deleted.
    const pastPeriods = sortedPeriods
        .filter((period) => !isUpcomingPeriod(period, today))
        .reverse();
    const renderChip = (period: UnavailabilityPeriod, isPast: boolean) => (
        <li
            key={period.id}
            className={`${styles.chip} ${isPast ? styles.pastPeriod : ""}`}
        >
            <span className={styles.periodIcon} aria-hidden="true">
                <CalendarIcon size={12} />
            </span>
            <span className={styles.periodDates}>
                {formatDate(period.startDate)} – {formatDate(period.endDate)}
            </span>
            {period.reason && (
                // long reasons are cut with "…", the full text is in the tooltip
                <span className={styles.periodReason} title={period.reason}>
                    {period.reason}
                </span>
            )}
            <span className={styles.periodDuration}>
                {getPeriodDuration(period)}
            </span>
        </li>
    );

    const initials = user?.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase();

    return (
        <>
            {/* User View Modal */}
            <Modal
                isOpen={user !== null && !isEditUserOpen}
                onClose={onClose}
                labelledBy="user-details-title"
                showCloseButton={true}
                wide
            >
                {user && (
                    <div className={`${styles.container} ${styles.viewContainer}`}>
                        {/* Modal Title */}
                        <div className={styles.userHeader}>
                            <div className="form-title">
                                <h2 id="user-details-title">
                                    View User
                                </h2>
                            </div>
                        </div>

                        {/* Details on the left, unavailabilities on the right */}
                        <div className={styles.viewBody}>
                        {/* User details block  */}
                        <div className={styles.userDetails}>
                            {/* LHS */}
                            <div className={styles.userAvatar}>
                                <span className={styles.avatar} aria-hidden="true">
                                    {initials}
                                </span>

                                {canManageUsers && (
                                    <div className={styles.userActions}>
                                        <Button
                                            className={styles.editButton}
                                            type="button"
                                            variant="primary"
                                            aria-label="Edit User"
                                            disabled={
                                                isLoadingAbsences ||
                                                isLoadingDetails ||
                                                Boolean(detailsError)
                                            }
                                            onClick={() => setIsEditUserOpen(true)}
                                        >
                                            <EditIcon size={16} />
                                        </Button>

                                        {canDeleteUser(user, currentUserId) && (
                                            <DeleteUser
                                                user={user}
                                                onDeleted={(userId) => {
                                                    onUserDelete(userId);
                                                    onClose();
                                                }}
                                            />
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* RHS */}
                            {showDetailsLoading ? (
                                <p className={styles.userFields}>Loading user...</p>
                            ) : detailsError ? (
                                <div className={styles.userFields} role="alert">
                                    <p>{detailsError}</p>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={() =>
                                            setDetailsRetryCount((count) => count + 1)
                                        }
                                    >
                                        Retry
                                    </Button>
                                </div>
                            ) : (
                                <div className={styles.userFields}>

                                    <div className={styles.formRow}>
                                        <div className={styles.usernameField}>
                                            <label>Username</label>
                                            <p className={styles.fieldValue}>{user.username}</p>
                                        </div>

                                        <div className={styles.roleField}>
                                            <label>Role</label>
                                            <span className={`${styles.roleBadge} ${styles[roleClassNames[user.role]]}`}>
                                                {getUserRoleLabel(user.role)}
                                            </span>
                                        </div>
                                    </div>

                                    <div className={styles.field}>
                                        <label>First name</label>
                                        <p className={`${styles.fieldValue} ${!user.first_name ? styles.placeholder : ""}`}>
                                            {user.first_name || "—"}
                                        </p>
                                    </div>

                                    <div className={styles.field}>
                                        <label>Last name</label>
                                        <p className={`${styles.fieldValue} ${!user.last_name ? styles.placeholder : ""}`}>
                                            {user.last_name || "—"}
                                        </p>
                                    </div>

                                    <div className={styles.field}>
                                        <label>Email</label>
                                        <p className={`${styles.fieldValue} ${!user.email ? styles.placeholder : ""}`}>
                                            {user.email || "—"}
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* User availabilities block  */}
                        <section className={styles.unavail}>
                            <div className={styles.unavailHeader}>
                                <h3>Unavailabilities</h3>

                                {canManageUnavailability && (
                                    <Button
                                        type="button"
                                        disabled={
                                            isLoadingAbsences ||
                                            isLoadingDetails ||
                                            Boolean(absenceFetchError)
                                        }
                                        onClick={() => {
                                            // Always get the periods again, someone
                                            // else may have changed them meanwhile.
                                            onUserChange({ ...user, unavailabilitiesLoaded: false });
                                            setIsUpdateModalOpen(true);
                                        }}
                                    >
                                        Manage Unavailability
                                    </Button>
                                )}
                            </div>
                            {absenceFetchError ? (
                                <div role="alert">
                                    <p>{absenceFetchError}</p>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={() =>
                                            setAbsenceRetryCount((count) => count + 1)
                                        }
                                    >
                                        Retry
                                    </Button>
                                </div>
                            ) : isAbsencesPending ? (
                                showAbsencesLoading ? <p>Loading unavailabilities...</p> : null
                            ) : (
                                <>
                                    {absenceActionError && !isUpdateModalOpen && (
                                        <p className={styles.formError} role="alert">
                                            {absenceActionError}
                                        </p>
                                    )}
                                    <h4 className={styles.periodGroupHeading}>
                                        Future ({upcomingPeriods.length})
                                    </h4>
                                    {upcomingPeriods.length > 0 ? (
                                        <ul className={styles.chipList}>
                                            {upcomingPeriods.map((period) => renderChip(period, false))}
                                        </ul>
                                    ) : (
                                        <p className={styles.emptyPeriods}>
                                            No upcoming unavailability periods.
                                        </p>
                                    )}
                                    {pastPeriods.length > 0 && (
                                        <>
                                            <h4 className={styles.periodGroupHeading}>
                                                Past ({pastPeriods.length})
                                            </h4>
                                            <ul className={styles.chipList}>
                                                {pastPeriods.map((period) => renderChip(period, true))}
                                            </ul>
                                        </>
                                    )}
                                </>
                            )}
                        </section>
                        </div>
                    </div>
                )}
            </Modal >

            {/* Manage Availability Modal */}
            < Modal
                isOpen={user !== null && isUpdateModalOpen && !isLoadingAbsences && !absenceFetchError
                }
                onClose={() => {
                    setIsUpdateModalOpen(false);
                    resetPeriodForm();
                }}
                labelledBy="update-unavailability-title"
            >
                {user && (
                    <div className={styles.container}>
                        {/* Modal Title */}
                        <div className={styles.manageHeader}>
                            <div className="form-title">
                                <h2 id="update-unavailability-title">
                                    Manage Unavailability
                                </h2>
                                <p className="form-description">
                                    Add, edit, or remove unavailability periods for {user.name}.
                                </p>
                            </div>
                        </div>

                        <div className={styles.manageContent}>
                            <form
                                noValidate
                                className={styles.manageLhs}
                                onSubmit={handleAddUnavailability}
                            >
                                <h3>
                                    {editingPeriodId === null
                                        ? "Add Unavailability"
                                        : "Edit Unavailability"}
                                </h3>

                                {/* Add Unavailability Section */}
                                <div className={styles.manageForm}>
                                    <div className={styles.dateField}>
                                        <label htmlFor="unavailability-start">
                                            Start date <span>*</span>
                                        </label>
                                        <input
                                            id="unavailability-start"
                                            type="date"
                                            min={editingPeriodId === null ? today : undefined}
                                            value={startDate}
                                            onChange={(event) =>
                                                setStartDate(event.target.value)
                                            }
                                            aria-invalid={Boolean(errors.startDate)}
                                            aria-describedby={
                                                errors.startDate
                                                    ? "unavailability-start-error"
                                                    : undefined
                                            }
                                        />
                                        {errors.startDate && (
                                            <small
                                                id="unavailability-start-error"
                                                className={styles.error}
                                            >
                                                {errors.startDate}
                                            </small>
                                        )}
                                    </div>
                                    <div className={styles.dateField}>
                                        <label htmlFor="unavailability-end">
                                            End date <span>*</span>
                                        </label>
                                        <input
                                            id="unavailability-end"
                                            type="date"
                                            min={startDate || today}
                                            value={endDate}
                                            onChange={(event) =>
                                                setEndDate(event.target.value)
                                            }
                                            aria-invalid={Boolean(errors.endDate)}
                                            aria-describedby={
                                                errors.endDate
                                                    ? "unavailability-end-error"
                                                    : undefined
                                            }
                                        />
                                        {errors.endDate && (
                                            <small
                                                id="unavailability-end-error"
                                                className={styles.error}
                                            >
                                                {errors.endDate}
                                            </small>
                                        )}
                                    </div>
                                </div>

                                <div className={styles.dateField}>
                                    <label htmlFor="unavailability-reason">Reason</label>
                                    <input
                                        id="unavailability-reason"
                                        type="text"
                                        maxLength={MAX_ABSENCE_REASON_LENGTH}
                                        placeholder="Vacation"
                                        value={reason}
                                        onChange={(event) => setReason(event.target.value)}
                                        aria-invalid={Boolean(errors.reason)}
                                        aria-describedby={errors.reason ? "unavailability-reason-error" : undefined}
                                    />
                                    {errors.reason && (
                                        <small id="unavailability-reason-error" className={styles.error}>
                                            {errors.reason}
                                        </small>
                                    )}
                                </div>

                                {/* Hours only make sense for a one-day absence */}
                                {startDate && startDate === endDate && (
                                    <div className={styles.dateField}>
                                        <label htmlFor="unavailability-hours">Hours</label>
                                        <input
                                            id="unavailability-hours"
                                            type="number"
                                            min={1}
                                            max={MAX_ABSENCE_HOURS}
                                            step={1}
                                            placeholder="Whole day"
                                            value={hours}
                                            onChange={(event) => setHours(event.target.value)}
                                            aria-invalid={Boolean(errors.hours)}
                                            aria-describedby={errors.hours ? "unavailability-hours-error" : undefined}
                                        />
                                        {errors.hours && (
                                            <small id="unavailability-hours-error" className={styles.error}>
                                                {errors.hours}
                                            </small>
                                        )}
                                    </div>
                                )}

                                {absenceActionError && (
                                    <p className={styles.formError} role="alert">
                                        {absenceActionError}
                                    </p>
                                )}

                                {/* Action Button */}
                                <div className={styles.periodFormActions}>
                                    {editingPeriodId !== null && (
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            disabled={isSubmittingAbsence}
                                            onClick={resetPeriodForm}
                                        >
                                            Cancel
                                        </Button>
                                    )}
                                    <Button
                                        type="submit"
                                        disabled={isSubmittingAbsence}
                                    >
                                        {editingPeriodId === null
                                            ? "+ Add Period"
                                            : "Save Changes"}
                                    </Button>
                                </div>
                            </form>

                            <div className={styles.existingPeriods}>
                                <h3>Existing Periods ({sortedPeriods.length})</h3>
                                {sortedPeriods.length === 0 ? (
                                    <p className={styles.emptyPeriods}>
                                        No periods yet.
                                    </p>
                                ) : (
                                    <ul className={styles.periodList}>
                                        {/* Upcoming first, then past (greyed out) */}
                                        {[...upcomingPeriods, ...pastPeriods].map((period) => (
                                            <li
                                                key={period.id}
                                                className={`${styles.periodRow} ${isUpcomingPeriod(period, today) ? "" : styles.pastPeriod} ${period.id === editingPeriodId ? styles.editingPeriod : ""}`}
                                            >
                                                <span className={styles.periodIcon} aria-hidden="true">
                                                    <CalendarIcon size={12} />
                                                </span>
                                                <span className={styles.periodDates}>
                                                    {formatDate(period.startDate)} – {formatDate(period.endDate)}
                                                </span>
                                                {period.reason && (
                                                    <span className={styles.periodReason}>
                                                        {period.reason}
                                                    </span>
                                                )}
                                                <span className={styles.periodDuration}>
                                                    {getPeriodDuration(period)}
                                                </span>
                                                <button
                                                    type="button"
                                                    className={styles.periodAction}
                                                    aria-label={`Edit unavailability ${period.startDate} to ${period.endDate}`}
                                                    onClick={() => {
                                                        setEditingPeriodId(period.id);
                                                        setStartDate(period.startDate);
                                                        setEndDate(period.endDate);
                                                        setReason(period.reason);
                                                        setHours(period.hours === null ? "" : String(period.hours));
                                                        setErrors({});
                                                        setAbsenceActionError("");
                                                    }}
                                                >
                                                    <EditIcon size={14} />
                                                </button>
                                                <button
                                                    type="button"
                                                    className={`${styles.periodAction} ${styles.deletePeriod}`}
                                                    aria-label={`Delete unavailability ${period.startDate} to ${period.endDate}`}
                                                    disabled={deletingAbsenceId !== null}
                                                    onClick={() =>
                                                        void handleRemoveUnavailability(period.id)
                                                    }
                                                >
                                                    <TrashIcon size={14} />
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </Modal >

            <EditUser
                user={isEditUserOpen ? user : null}
                onClose={() => {
                    setIsEditUserOpen(false);
                }}
                onUpdate={onUserChange}
            />
        </>
    );
}
