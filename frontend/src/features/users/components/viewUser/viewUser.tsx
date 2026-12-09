import { useEffect, useState, type FormEvent } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import Notification from "../../../../components/notification/notification";
import EditUser from "../editUser/editUser";
import {
    createUserAbsence,
    deleteUserAbsence,
    getUserAbsences,
    updateUserAbsence,
} from "../../usersApi";
import {
    canDeleteUser,
    getLocalDateValue,
    getUserRoleLabel,
    isUpcomingPeriod,
    toUnavailabilityPeriod,
    UserRole,
    type ApiAbsence,
    type UnavailabilityPeriod,
    type UpdateAbsencePayload,
    type User,
} from "../../usersTypes";
import styles from "./viewUser.module.css";
import { CalendarIcon, CloseIcon, EditIcon, TrashIcon } from "../../../../components/icons/Icons";
import DeleteUser from "../deleteUser/deleteUser";

interface ViewUserProps {
    user: User | null;
    canManageUsers: boolean;
    currentUserId: number | null;
    onClose: () => void;
    onUserChange: (user: User) => void;
    onUserDelete: (userId: number) => void;
}

type UnavailabilityErrors = Partial<
    Record<"startDate" | "endDate", string>
>;

function formatDate(date: string) {
    return new Date(`${date}T00:00:00`).toLocaleDateString();
}

function getPeriodDays(startDate: string, endDate: string) {
    const start = new Date(`${startDate}T00:00:00`).getTime();
    const end = new Date(`${endDate}T00:00:00`).getTime();
    return Math.round((end - start) / 86_400_000) + 1;
}

function getPeriodDuration(period: UnavailabilityPeriod) {
    return period.hours === null
        ? `${getPeriodDays(period.startDate, period.endDate)} days`
        : `${period.hours} hours`;
}

const roleClassNames: Record<UserRole, string> = {
    [UserRole.PRODUCT_OWNER]: "productOwner",
    [UserRole.DEVELOPER]: "developer",
    [UserRole.ENGINEERING_MANAGER]: "engineeringManager",
};

export default function ViewUser({
    user,
    canManageUsers,
    currentUserId,
    onClose,
    onUserChange,
    onUserDelete,
}: ViewUserProps) {
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [errors, setErrors] = useState<UnavailabilityErrors>({});
    const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
    const [isEditUserOpen, setIsEditUserOpen] = useState(false);
    const [editingPeriodId, setEditingPeriodId] = useState<number | null>(null);
    const [isLoadingAbsences, setIsLoadingAbsences] = useState(false);
    const [absenceFetchError, setAbsenceFetchError] = useState("");
    const [absenceActionError, setAbsenceActionError] = useState("");
    const [absenceRetryCount, setAbsenceRetryCount] = useState(0);
    const [isSubmittingAbsence, setIsSubmittingAbsence] = useState(false);
    const [deletingAbsenceId, setDeletingAbsenceId] = useState<number | null>(null);
    const today = getLocalDateValue();

    useEffect(() => {
        setStartDate("");
        setEndDate("");
        setErrors({});
        setIsUpdateModalOpen(false);
        setIsEditUserOpen(false);
        setEditingPeriodId(null);
        setAbsenceFetchError("");
        setAbsenceActionError("");
    }, [user?.id]);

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
        setErrors({});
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
                    reason: existing.reason,
                    hours: startDate === endDate ? existing.hours : null,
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
            const message = error instanceof Error
                ? error.message
                : "Failed to save the absence.";
            setAbsenceActionError(message);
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
                <span className={styles.periodReason}>
                    {period.reason}
                </span>
            )}
            <span className={styles.periodDuration}>
                {getPeriodDuration(period)}
            </span>
            {canManageUsers && (
                <button
                    type="button"
                    className={styles.removeChip}
                    aria-label={`Remove unavailability ${period.startDate} to ${period.endDate}`}
                    disabled={deletingAbsenceId !== null}
                    onClick={() =>
                        void handleRemoveUnavailability(period.id)
                    }
                >
                    <CloseIcon size={12} />
                </button>
            )}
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
            <Notification type="error" message={absenceActionError} />

            {/* User View Modal */}
            <Modal
                isOpen={user !== null && !isEditUserOpen}
                onClose={onClose}
                labelledBy="user-details-title"
                showCloseButton={true}
            >
                {user && (
                    <div className={styles.container}>
                        {/* Modal Title */}
                        <div className={styles.userHeader}>
                            <div className="form-title">
                                <h2 id="user-details-title">
                                    View User
                                </h2>
                            </div>
                        </div>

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
                                            disabled={isLoadingAbsences}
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
                        </div>

                        {/* User availabilities block  */}
                        <section className={styles.unavail}>
                            <div className={styles.unavailHeader}>
                                <h3>Unavailability ({upcomingPeriods.length})</h3>

                                {canManageUsers && (
                                    <Button
                                        type="button"
                                        disabled={isLoadingAbsences || Boolean(absenceFetchError)}
                                        onClick={() => setIsUpdateModalOpen(true)}
                                    >
                                        Manage Unavailability
                                    </Button>
                                )}
                            </div>
                            {isLoadingAbsences ? (
                                <p>Loading unavailabilities...</p>
                            ) : absenceFetchError ? (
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
                            ) : (
                                <>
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
                                            <h4 className={styles.pastHeading}>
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
                                                        setErrors({});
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
