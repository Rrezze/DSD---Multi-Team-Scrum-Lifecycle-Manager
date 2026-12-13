
/**
 * Add Members Component
 *
 * Displays developers who are not assigned to another team.
 * Allows the Engineering Manager to select multiple developers
 * and add them to the selected team.
 */

import { useState } from "react";
import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import Button from "../../../../components/button/Button";
import type { User } from "../../../../types/userTypes";
import styles from "./addMembers.module.css";

interface AddMembersProps {
    teamName: string;
    availableDevelopers: User[];
    onClose: () => void;
    onConfirm: (selectedMembers: User[]) => void;
}

export default function AddMembers({
    teamName,
    availableDevelopers,
    onClose,
    onConfirm,
}: AddMembersProps) {
    const [selectedIds, setSelectedIds] = useState<number[]>([]);

    // Select or deselect a developer.
    const handleToggle = (userId: number) => {
        setSelectedIds((currentIds) =>
            currentIds.includes(userId)
                ? currentIds.filter((id) => id !== userId)
                : [...currentIds, userId]
        );
    };
    const allSelected =
        availableDevelopers.length > 0 &&
        selectedIds.length === availableDevelopers.length;

    // Select every developer, or clear the selection if all are selected.
    const handleToggleAll = () => {
        setSelectedIds(
            allSelected ? [] : availableDevelopers.map((user) => user.id)
        );
    };

    // Return the selected developers to the parent component.
    const handleConfirm = () => {
        const selectedMembers = availableDevelopers.filter((user) =>
            selectedIds.includes(user.id)
        );

        onConfirm(selectedMembers);
    };

    return (
        <Modal
            isOpen={true}
            onClose={onClose}
            labelledBy="add-members-title"
            fixedLayout
            showCloseButton={false}
        >
            <div className={`${styles.addMembersPage} ${modalStyles.content}`}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="add-members-title">Add Members</h2>
                        <p className="form-description">
                            Select developers to add to <strong>{teamName}</strong>.
                        </p>
                    </div>
                </header>

                <div className={`${styles.content} ${modalStyles.scrollArea}`}>
                    <div className={styles.selectionCount}>
                        <label className={styles.selectAll}>
                            <input
                                type="checkbox"
                                checked={allSelected}
                                onChange={handleToggleAll}
                                disabled={availableDevelopers.length === 0}
                            />
                            Select all
                        </label>
                        <span>{selectedIds.length} developer(s) selected</span>
                    </div>

                    <div className={styles.developerList}>
                        {availableDevelopers.length > 0 ? (
                            availableDevelopers.map((user) => (
                                <label
                                    key={user.id}
                                    className={styles.developerOption}
                                >
                                    <input
                                        type="checkbox"
                                        checked={selectedIds.includes(user.id)}
                                        onChange={() => handleToggle(user.id)}
                                    />

                                    <div className={styles.developerInfo}>
                                        <strong>{user.name}</strong>
                                        <span>{user.email}</span>
                                        <small>{user.role}</small>
                                    </div>
                                </label>
                            ))
                        ) : (
                            <p className={styles.emptyState}>
                                No available developers to add.
                            </p>
                        )}
                    </div>
                </div>

                <footer className={`${styles.formActions} ${modalStyles.footer}`}>
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={onClose}
                    >
                        Cancel
                    </Button>

                    <Button
                        type="button"
                        onClick={handleConfirm}
                        disabled={selectedIds.length === 0}
                    >
                        Confirm Assignment
                    </Button>
                </footer>
            </div>
        </Modal>
    );
}
