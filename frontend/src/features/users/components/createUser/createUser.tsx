import { useState, type FormEvent } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import Notification from "../../../../components/notification/notification";
import { ApiFieldsError, createUser } from "../../usersApi";
import {
    EMAIL_PATTERN,
    USER_ROLE_OPTIONS,
    USERNAME_PATTERN,
    UserRole,
    type ApiUser,
} from "../../usersTypes";
import styles from "./createUser.module.css";

interface CreateUserProps {
    onCreated: (user: ApiUser) => void;
}

const MAX_USERNAME_LENGTH = 30;
const MAX_NAME_LENGTH = 30;

type FormField = "username" | "firstName" | "lastName" | "email";

// Backend field names to the form fields they belong to.
const API_FIELDS: Record<string, FormField> = {
    username: "username",
    first_name: "firstName",
    last_name: "lastName",
    email: "email",
};

export default function CreateUser({ onCreated }: CreateUserProps) {

    const [isOpen, setIsOpen] = useState(false);
    const [username, setUsername] = useState("");
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [email, setEmail] = useState("");
    const [errors, setErrors] = useState<Partial<Record<FormField, string>>>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [successMessage, setSuccessMessage] = useState("");
    const [actionError, setActionError] = useState("");

    const handleOpen = () => {
        setUsername("");
        setFirstName("");
        setLastName("");
        setEmail("");
        setErrors({});
        setActionError("");
        setSuccessMessage("");
        setIsOpen(true);
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (isSubmitting) return;

        const newErrors: Partial<Record<FormField, string>> = {};
        const trimmedUsername = username.trim();
        const trimmedFirstName = firstName.trim();
        const trimmedLastName = lastName.trim();

        if (!trimmedUsername) {
            newErrors.username = "Username is required.";
        } else if (trimmedUsername.length > MAX_USERNAME_LENGTH) {
            newErrors.username = `Username must be at most ${MAX_USERNAME_LENGTH} characters.`;
        } else if (!USERNAME_PATTERN.test(trimmedUsername)) {
            newErrors.username = "Username can only contain letters, numbers, dots and underscores.";
        }

        if (email.trim() && !EMAIL_PATTERN.test(email.trim())) {
            newErrors.email = "Enter a valid email address.";
        }

        if (trimmedFirstName.length > MAX_NAME_LENGTH) {
            newErrors.firstName = `First name must be at most ${MAX_NAME_LENGTH} characters.`;
        }

        if (trimmedLastName.length > MAX_NAME_LENGTH) {
            newErrors.lastName = `Last name must be at most ${MAX_NAME_LENGTH} characters.`;
        }

        setErrors(newErrors);

        if (Object.keys(newErrors).length === 0) {
            setIsSubmitting(true);
            setActionError("");
            try {
                const user = await createUser({
                    username: trimmedUsername,
                    first_name: firstName.trim(),
                    last_name: lastName.trim(),
                    email: email.trim(),
                });
                onCreated(user);
                setIsOpen(false);
                setSuccessMessage("User created successfully!");
            } catch (error) {
                // Field errors go under their input, anything else under the form.
                const fieldErrors: Partial<Record<FormField, string>> = {};
                if (error instanceof ApiFieldsError) {
                    for (const [field, message] of Object.entries(error.fieldErrors)) {
                        const formField = API_FIELDS[field];
                        if (formField) fieldErrors[formField] = message;
                    }
                }
                if (Object.keys(fieldErrors).length > 0) {
                    setErrors(fieldErrors);
                } else {
                    setActionError(
                        error instanceof Error ? error.message : "Failed to create user."
                    );
                }
            } finally {
                setIsSubmitting(false);
            }
        }
    };

    return (
        <>
            <div className={styles.actions}>
                <Notification type="success" message={successMessage} />
                <Button type="button" onClick={handleOpen}>
                    + Create User
                </Button>
            </div>

            <Modal
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                labelledBy="create-user-title"
                showCloseButton={false}
            >
                <div className={styles.container}>
                    <div className={styles.createHeader}>
                        <div className="form-title">
                            <h2 id="create-user-title">Create new user</h2>
                            <p className="form-description">Add a new user to your organization.</p>
                        </div>
                    </div>

                    <form noValidate onSubmit={handleSubmit}>
                        <div className={styles.formBody}>
                            <div className={styles.formGroup}>
                                <label htmlFor="create-user-username">Username <span>*</span></label>
                                <input
                                    id="create-user-username"
                                    type="text"
                                    autoComplete="username"
                                    maxLength={MAX_USERNAME_LENGTH}
                                    value={username}
                                    onChange={(event) => setUsername(event.target.value)}
                                    aria-invalid={Boolean(errors.username)}
                                    aria-describedby={errors.username ? "create-user-username-error" : undefined}
                                />
                                {errors.username && (
                                    <small id="create-user-username-error" className={styles.error}>
                                        {errors.username}
                                    </small>
                                )}
                            </div>

                            <div className={styles.formGroup}>
                                <label htmlFor="create-user-first-name">First name</label>
                                <input
                                    id="create-user-first-name"
                                    type="text"
                                    autoComplete="given-name"
                                    maxLength={MAX_NAME_LENGTH}
                                    value={firstName}
                                    onChange={(event) => setFirstName(event.target.value)}
                                />
                                {errors.firstName && (
                                    <small id="create-user-firstname-error" className={styles.error}>
                                        {errors.firstName}
                                    </small>
                                )}
                            </div>

                            <div className={styles.formGroup}>
                                <label htmlFor="create-user-last-name">Last name</label>
                                <input
                                    id="create-user-last-name"
                                    type="text"
                                    autoComplete="family-name"
                                    maxLength={MAX_NAME_LENGTH}
                                    value={lastName}
                                    onChange={(event) => setLastName(event.target.value)}
                                />
                                {errors.lastName && (
                                    <small id="create-user-lastname-error" className={styles.error}>
                                        {errors.lastName}
                                    </small>
                                )}
                            </div>

                            <div className={styles.formGroup}>
                                <label htmlFor="create-user-email">Email</label>
                                <input
                                    id="create-user-email"
                                    type="email"
                                    autoComplete="email"
                                    value={email}
                                    onChange={(event) => setEmail(event.target.value)}
                                    aria-invalid={Boolean(errors.email)}
                                    aria-describedby={errors.email ? "create-user-email-error" : undefined}
                                />
                                {errors.email && (
                                    <small id="create-user-email-error" className={styles.error}>
                                        {errors.email}
                                    </small>
                                )}
                            </div>

                            <div className={styles.formGroup}>
                                <label htmlFor="create-user-role">Role <span> * </span></label>
                                <select
                                    id="create-user-role"
                                    value={UserRole.DEVELOPER}
                                    disabled
                                >
                                    {USER_ROLE_OPTIONS.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {actionError && (
                            <p className={styles.formError} role="alert">
                                {actionError}
                            </p>
                        )}

                        <div className={styles.createFooter}>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setIsOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" disabled={isSubmitting}>
                                {isSubmitting ? "Creating..." : "Create User"}
                            </Button>
                        </div>
                    </form>
                </div>
            </Modal>
        </>
    );
}
