import { useState } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import { deleteUser } from "../../usersApi";
import type { User } from "../../usersTypes";
import styles from "./deleteUser.module.css";
import { TrashIcon } from "../../../../components/icons/Icons";

interface DeleteUserProps {
    user: User;
    onDeleted: (userId: number) => void;
}

export default function DeleteUser({ user, onDeleted }: DeleteUserProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");
    const titleId = `delete-user-title-${user.id}`;

    const handleDelete = async () => {
        if (isDeleting) return;

        setIsDeleting(true);
        setErrorMessage("");
        try {
            await deleteUser(user.id);
            setIsOpen(false);
            onDeleted(user.id);
        } catch (error) {
            setErrorMessage(
                error instanceof Error ? error.message : "Failed to delete user."
            );
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <>
            <button
                type="button"
                className={styles.deleteButton}
                aria-label={`Delete ${user.username}`}
                title={`Delete ${user.username}`}
                onClick={(event) => {
                    event.stopPropagation();
                    setErrorMessage("");
                    setIsOpen(true);
                }}
            >
                <TrashIcon size={16} />
            </button>

            <Modal
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                labelledBy={titleId}
                showCloseButton={false}
            >
                <div className={styles.container}>
                    <div className={styles.manageHeader}>
                        <div className="form-title">
                            <h2 id={titleId}>Delete user</h2>
                        </div>
                    </div>

                    <div className={styles.formBody}>
                        <p className={styles.confirmationText}>
                            Are you sure you want to delete{" "}
                            <strong>{user.username}</strong>?
                        </p>
                        {errorMessage && (
                            <small className={styles.error} role="alert">
                                {errorMessage}
                            </small>
                        )}
                    </div>
                    <div className={styles.deleteFooter}>
                        <Button
                            type="button"
                            variant="secondary"
                            disabled={isDeleting}
                            onClick={() => setIsOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="danger"
                            disabled={isDeleting}
                            onClick={() => void handleDelete()}
                        >
                            {isDeleting ? "Deleting..." : "Delete"}
                        </Button>
                    </div>

                </div>
            </Modal>
        </>
    );
}
