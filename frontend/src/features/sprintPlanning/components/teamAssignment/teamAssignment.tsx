import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import type { PlanningTeam } from "../../sprintPlanningTypes";
import styles from "./teamAssignment.module.css";

interface TeamAssignmentProps {
    isOpen: boolean;
    teams: PlanningTeam[];
    selection: number[];
    onSelectionChange: (selection: number[]) => void;
    search: string;
    onSearchChange: (value: string) => void;
    onClose: () => void;
    onSave: () => Promise<void>;
}

export default function TeamAssignment({
    isOpen,
    teams,
    selection,
    onSelectionChange,
    search,
    onSearchChange,
    onClose,
    onSave,
}: TeamAssignmentProps) {
    const activeTeams = teams.filter((team) => team.is_active);
    const visibleTeams = activeTeams.filter((team) =>
        team.name.toLowerCase().includes(search.trim().toLowerCase())
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            labelledBy="team-assignment-title"
            fixedLayout
            showCloseButton={false}
        >
            <div className={`${styles.teamModal} ${modalStyles.content}`}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="team-assignment-title">Assign teams</h2>
                    </div>
                </header>
                <div className={`${styles.teamModalBody} ${modalStyles.scrollArea}`}>
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => onSearchChange(event.target.value)}
                        placeholder="Search teams..."
                        aria-label="Search teams"
                    />
                    <p className={styles.teamModalHint}>
                        Team assignment is optional. Leave all teams unchecked to keep this ticket unassigned.
                    </p>
                    <div className={styles.teamModalOptions}>
                        {visibleTeams.map((team) => (
                            <label key={team.id}>
                                <input
                                    type="checkbox"
                                    checked={selection.includes(team.id)}
                                    onChange={(event) => onSelectionChange(
                                        event.target.checked
                                            ? [...selection, team.id]
                                            : selection.filter((id) => id !== team.id)
                                    )}
                                />
                                {team.name}
                            </label>
                        ))}
                        {activeTeams.length === 0 && (
                            <p className={styles.teamModalEmpty}>No active teams are available.</p>
                        )}
                        {activeTeams.length > 0 && visibleTeams.length === 0 && (
                            <p className={styles.teamModalEmpty}>No teams match this search.</p>
                        )}
                    </div>
                </div>
                <footer className={`${styles.actions} ${modalStyles.footer}`}>
                    <Button type="button" variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        onClick={() => void onSave()}
                    >
                        Save
                    </Button>
                </footer>
            </div>
        </Modal>
    );
}
