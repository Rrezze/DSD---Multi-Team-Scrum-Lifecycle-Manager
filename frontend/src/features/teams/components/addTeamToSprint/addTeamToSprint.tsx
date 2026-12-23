/**
 * Add Team to Sprint Modal
 *
 * Allows the Engineering Manager to add an existing team to the selected
 * sprint only: a team that was removed from it, or a deleted team. Its
 * members from its last earlier sprint can come along.
 *
 * The parent component handles API requests and persistence.
 * The shared Modal component handles the dialog overlay and closing.
 */

import { useState } from "react";
import type { FormEvent } from "react";

import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import Button from "../../../../components/button/Button";
import { SearchIcon } from "../../../../components/icons/Icons";
import type { ApiTeam } from "../../teamsTypes";

import styles from "./addTeamToSprint.module.css";

interface AddTeamToSprintProps {
    isOpen: boolean;
    sprintName: string;

    // The teams that are not in the selected sprint (also deleted ones).
    teams: ApiTeam[];
    onClose: () => void;

    // Sends the chosen team to the parent for the backend request.
    onAdd: (team: ApiTeam, withMembers: boolean) => Promise<void>;
}

export default function AddTeamToSprint({
    isOpen,
    sprintName,
    teams,
    onClose,
    onAdd,
}: AddTeamToSprintProps) {
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
    const [withMembers, setWithMembers] = useState(true);
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Filter teams by name, sorted by name.
    const filteredTeams = teams
        .filter((team) =>
            team.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
        )
        .sort((a, b) => a.name.localeCompare(b.name));

    const selectedTeam = teams.find((team) => team.id === selectedTeamId) ?? null;

    /**
     * Send the selected team to the parent.
     *
     * The parent adds it to the sprint through the backend API
     * and closes the modal when it succeeds.
     */
    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (isSubmitting || selectedTeam === null) return;

        try {
            setIsSubmitting(true);
            setError("");
            await onAdd(selectedTeam, withMembers);
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Failed to add the team. Please try again."
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            labelledBy="add-team-to-sprint-title"
            fixedLayout
            showCloseButton={false}
        >
            <div className={`${styles.addTeamPage} ${modalStyles.content}`}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="add-team-to-sprint-title">Add Team to Sprint</h2>
                        <p className="form-description">
                            Add an existing team to {sprintName}
                        </p>
                    </div>
                </header>

                <form className={styles.form} onSubmit={handleSubmit}>
                    <div className={`${styles.formBody} ${modalStyles.scrollArea}`}>
                        {teams.length === 0 ? (
                            <p className={styles.emptyState}>
                                Every team is already in this sprint.
                            </p>
                        ) : (
                            <div className={styles.formGroup}>
                                <label htmlFor="add-team-search">Team</label>

                                <div className={styles.searchWrapper}>
                                    <SearchIcon className={styles.searchIcon} />
                                    <input
                                        id="add-team-search"
                                        type="search"
                                        placeholder="Search teams..."
                                        value={searchTerm}
                                        onChange={(event) =>
                                            setSearchTerm(event.target.value)
                                        }
                                        autoComplete="off"
                                        disabled={isSubmitting}
                                    />
                                </div>

                                <div
                                    className={styles.teamList}
                                    role="group"
                                    aria-label="Teams not in this sprint"
                                >
                                    {filteredTeams.length > 0 ? (
                                        filteredTeams.map((team) => (
                                            <button
                                                key={team.id}
                                                type="button"
                                                className={
                                                    team.id === selectedTeamId
                                                        ? styles.teamOptionSelected
                                                        : styles.teamOption
                                                }
                                                aria-pressed={team.id === selectedTeamId}
                                                onClick={() => {
                                                    setSelectedTeamId(team.id);
                                                    setError("");
                                                }}
                                                disabled={isSubmitting}
                                            >
                                                <span className={styles.teamName}>
                                                    {team.name}
                                                </span>
                                                {!team.is_active && (
                                                    <span className={styles.deletedLabel}>
                                                        Deleted
                                                    </span>
                                                )}
                                            </button>
                                        ))
                                    ) : (
                                        <p className={styles.noResults}>
                                            No teams found.
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}

                        <label className={styles.checkboxLabel}>
                            <input
                                type="checkbox"
                                checked={withMembers}
                                onChange={(event) =>
                                    setWithMembers(event.target.checked)
                                }
                                disabled={isSubmitting || teams.length === 0}
                            />
                            Restore user memberships
                        </label>

                        {/* API error feedback */}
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
                            disabled={isSubmitting}
                        >
                            Cancel
                        </Button>

                        <Button
                            type="submit"
                            disabled={isSubmitting || selectedTeam === null}
                        >
                            {isSubmitting ? "Adding..." : "Add to Sprint"}
                        </Button>
                    </footer>
                </form>
            </div>
        </Modal>
    );
}
