import { useEffect, useState, type FormEvent } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import Notification from "../../../../components/notification/notification";
import type { User } from "../../usersTypes";
import { EMAIL_PATTERN, USER_ROLE_OPTIONS } from "../../usersTypes";
import { ApiFieldsError, updateUser } from "../../usersApi";
import styles from "./editUser.module.css";

interface EditUserProps {
    user: User | null;
    onClose: () => void;
    onUpdate: (user: User) => void;
}

const MAX_NAME_LENGTH = 30;

export default function EditUser({ user, onClose, onUpdate }: EditUserProps) {
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [email, setEmail] = useState("");
    const [successMessage, setSuccessMessage] = useState("");
    const [actionError, setActionError] = useState("");
    const [emailError, setEmailError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (user) {
            setFirstName(user.first_name);
            setLastName(user.last_name);
            setEmail(user.email);
            setSuccessMessage("");
            setActionError("");
            setEmailError("");
        }
    }, [user?.id]);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!user || isSubmitting) return;

        const trimmedFirstName = firstName.trim();
        const trimmedLastName = lastName.trim();

        if (trimmedFirstName.length > MAX_NAME_LENGTH || trimmedLastName.length > MAX_NAME_LENGTH) {
            setActionError(`First name and last name must be at most ${MAX_NAME_LENGTH} characters.`);
            return;
        }
        if (email.trim() && !EMAIL_PATTERN.test(email.trim())) {
            setEmailError("Enter a valid email address.");
            return;
        }

        setIsSubmitting(true);
        setActionError("");
        setEmailError("");
        try {
            const updatedUser = await updateUser(user.id, {
                first_name: firstName.trim(),
                last_name: lastName.trim(),
                email: email.trim(),
            });
            const name = [updatedUser.first_name, updatedUser.last_name]
                .filter(Boolean)
                .join(" ");
            onUpdate({
                ...user,
                ...updatedUser,
                name: name || updatedUser.username,
            });
            setSuccessMessage("User updated successfully!");
            onClose();
        } catch (error) {
            if (error instanceof ApiFieldsError && error.fieldErrors.email) {
                setEmailError(error.fieldErrors.email);
            } else {
                setActionError(
                    error instanceof Error ? error.message : "Failed to update user."
                );
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            <Notification type="success" message={successMessage} />
            <Modal
                isOpen={user !== null}
                onClose={onClose}
                labelledBy="edit-user-title"
                showCloseButton={false}
            >
                {user && (
                    <div className={styles.container}>
                        {/* Modal Title */}
                        <div className={styles.editHeader}>
                            <div className="form-title">
                                <h2 id="edit-user-title">
                                    Edit User
                                </h2>
                            </div>
                        </div>

                        {/* Edit Form */}
                        <form noValidate onSubmit={handleSubmit}>
                            <div className={styles.formBody}>
                                <div className={styles.formGroup}>
                                    <label htmlFor="edit-user-first-name">First name</label>
                                    <input
                                        id="edit-user-first-name"
                                        type="text"
                                        autoComplete="given-name"
                                        maxLength={MAX_NAME_LENGTH}
                                        value={firstName}
                                        onChange={(event) => setFirstName(event.target.value)}
                                    />
                                </div>

                                <div className={styles.formGroup}>
                                    <label htmlFor="edit-user-last-name">Last name</label>
                                    <input
                                        id="edit-user-last-name"
                                        type="text"
                                        autoComplete="family-name"
                                        maxLength={MAX_NAME_LENGTH}
                                        value={lastName}
                                        onChange={(event) => setLastName(event.target.value)}
                                    />
                                </div>

                                <div className={styles.formGroup}>
                                    <label htmlFor="edit-user-email">Email</label>
                                    <input
                                        id="edit-user-email"
                                        type="email"
                                        autoComplete="email"
                                        value={email}
                                        onChange={(event) => {
                                            setEmail(event.target.value);
                                            setEmailError("");
                                        }}
                                        aria-invalid={Boolean(emailError)}
                                        aria-describedby={emailError ? "edit-user-email-error" : undefined}
                                    />
                                    {emailError && (
                                        <small id="edit-user-email-error" className={styles.error}>
                                            {emailError}
                                        </small>
                                    )}
                                </div>
                                <div className={styles.formGroup}>
                                    <label htmlFor="edit-user-role">Role <span>*</span> </label>
                                    <select
                                        id="edit-user-role"
                                        value={user.role}
                                        disabled
                                    >
                                        {USER_ROLE_OPTIONS.map((option) => (
                                            <option key={option.value} value={option.value}>
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                {actionError && (
                                    <small className={styles.error} role="alert">
                                        {actionError}
                                    </small>
                                )}
                            </div>

                            {/* Form Actions */}
                            <div className={styles.editFooter}>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    disabled={isSubmitting}
                                    onClick={onClose}
                                >
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={isSubmitting}>
                                    {isSubmitting ? "Saving..." : "Save Changes"}
                                </Button>
                            </div>
                        </form>
                    </div>
                )}
            </Modal>
        </>
    );
}
