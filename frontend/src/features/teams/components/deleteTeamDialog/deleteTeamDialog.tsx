/**
 * Delete Team Dialog
 *
 * Asks the Engineering Manager to confirm before a team is deleted.
 * Uses a modal instead of window.confirm, so the browser can't
 * let the user turn the confirmation off.
 */

import { useState } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import type { ApplyTo } from "../../teamsApi";
import type { Team } from "../../teamsTypes";
import styles from "./deleteTeamDialog.module.css";

interface DeleteTeamDialogProps {
    team: Team;
    sprintName: string;
    isDeleting: boolean;
    onCancel: () => void;
    onConfirm: (applyTo: ApplyTo) => void;
}

export default function DeleteTeamDialog({
    team,
    sprintName,
    isDeleting,
    onCancel,
    onConfirm,
}: DeleteTeamDialogProps) {
    const titleId = `delete-team-title-${team.id}`;
    // Unticked: the team is only removed from this sprint (TEAM-5a).
    const [applyToFollowing, setApplyToFollowing] = useState(false);

    return (
        <Modal
            isOpen={true}
            onClose={() => {
                if (!isDeleting) onCancel();
            }}
            labelledBy={titleId}
            fixedLayout
            showCloseButton={false}
        >
            <div className={`${styles.content} ${modalStyles.content}`}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id={titleId}>Delete {team.name}?</h2>
                    </div>
                </header>

                <div className={modalStyles.scrollArea}>
                    <p className="form-description">
                        It will be removed from {sprintName} and its members
                        will go back to "Not in a Team". Earlier sprints
                        keep it.
                    </p>
                    <label className={styles.applyToOption}>
                        <input
                            type="checkbox"
                            checked={applyToFollowing}
                            onChange={(event) =>
                                setApplyToFollowing(event.target.checked)
                            }
                            disabled={isDeleting}
                        />
                        Also delete it from the sprints after {sprintName}
                    </label>
                </div>

                <footer className={`${styles.footer} ${modalStyles.footer}`}>
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={isDeleting}
                        onClick={onCancel}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="danger"
                        disabled={isDeleting}
                        onClick={() =>
                            onConfirm(applyToFollowing ? "following" : "sprint")
                        }
                    >
                        {isDeleting ? "Deleting..." : "Delete team"}
                    </Button>
                </footer>
            </div>
        </Modal>
    );
}