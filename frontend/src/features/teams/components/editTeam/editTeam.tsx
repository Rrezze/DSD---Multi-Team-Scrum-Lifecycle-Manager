
/**
 * Edit Team Component
 *
 * Allows the Engineering Manager to rename a team and update its description.
 */

import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import Button from "../../../../components/button/Button";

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
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            labelledBy="edit-team-title"
            fixedLayout
            showCloseButton={false}
        >
            <div className={`${styles.editTeamPage} ${modalStyles.content}`}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="edit-team-title">Edit Team</h2>
                        <p className="form-description">Update team information.</p>
                    </div>
                </header>

                <form className={styles.form} onSubmit={handleSubmit}>
                    <div className={`${styles.formBody} ${modalStyles.scrollArea}`}>
                    {/* Team name */}
                    <div className={styles.formGroup}>
                        <label htmlFor="edit-team-name">
                            Team Name <span>*</span>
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
                            maxLength={1000}
                            disabled={isSaving}
                        />
                    </div>

                    {error && (
                        <p className={styles.errorMessage} role="alert">
                            {error}
                        </p>
                    )}

                    </div>

                    <footer className={`${styles.formActions} ${modalStyles.footer}`}>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={onClose}
                            disabled={isSaving}
                        >
                            Cancel
                        </Button>

                        <Button
                            type="submit"
                            disabled={isSaving}
                        >
                            {isSaving ? "Saving..." : "Save Changes"}
                        </Button>
                    </footer>
                </form>
            </div>
        </Modal>
    );
}
