
/**
 * Edit Team Component
 *
 * Allows the Engineering Manager to rename a team and update its description.
 */

import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import Modal from "../../../../components/modal/Modal";

import type { User } from "../../../../types/userTypes";
import type { Team } from "../../teamsTypes";

import styles from "./editTeam.module.css";

interface EditTeamProps {
    isOpen: boolean;
    team: Team;
    onClose: () => void;
    onSave: (updatedTeam: Team, newUsers: User[]) => Promise<void>;
}

export default function EditTeam({
    isOpen,
    team,
    onClose,
    onSave,
}: EditTeamProps) {
    const [teamName, setTeamName] = useState(team.name);
    const [description, setDescription] = useState(team.description);

    const [error, setError] = useState("");
    const [isSaving, setIsSaving] = useState(false);

    // Reset temporary changes when a different team is opened.
    useEffect(() => {
        setTeamName(team.name);
        setDescription(team.description);
        setError("");
        setIsSaving(false);
    }, [team]);

    // Validate and save the updated team.
    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        const trimmedName = teamName.trim();

        if (!trimmedName) {
            setError("Team name is required.");
            return;
        }

        const updatedTeam: Team = {
            ...team,
            name: trimmedName,
            description: description.trim(),
        };

        try {
            setIsSaving(true);
            setError("");

            await onSave(updatedTeam, []);
        } catch (saveError) {
            setError(
                saveError instanceof Error
                    ? saveError.message
                    : "Failed to save team changes."
            );
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose}>
            <div className={styles.editTeamPage}>
                <header className={styles.pageHeader}>
                    <h1 id="edit-team-title">Edit Team</h1>
                    <p>Update team information.</p>
                </header>

                <form className={styles.form} onSubmit={handleSubmit}>
                    {/* Team name */}
                    <div className={styles.formGroup}>
                        <label htmlFor="edit-team-name">
                            Team Name
                        </label>

                        <input
                            id="edit-team-name"
                            type="text"
                            value={teamName}
                            onChange={(event) =>
                                setTeamName(event.target.value)
                            }
                            maxLength={80}
                            required
                            disabled={isSaving}
                        />
                    </div>

                    {/* Team description */}
                    <div className={styles.formGroup}>
                        <label htmlFor="edit-team-description">
                            Description
                        </label>

                        <textarea
                            id="edit-team-description"
                            value={description}
                            onChange={(event) =>
                                setDescription(event.target.value)
                            }
                            rows={3}
                            disabled={isSaving}
                        />
                    </div>

                    {error && (
                        <p className={styles.errorMessage} role="alert">
                            {error}
                        </p>
                    )}

                    {/* Form actions */}
                    <div className={styles.formActions}>
                        <button
                            type="button"
                            className={styles.cancelButton}
                            onClick={onClose}
                            disabled={isSaving}
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            className={styles.saveButton}
                            disabled={isSaving}
                        >
                            {isSaving ? "Saving..." : "Save Changes"}
                        </button>
                    </div>
                </form>
            </div>
        </Modal>
    );
}
