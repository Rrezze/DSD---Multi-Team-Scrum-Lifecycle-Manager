import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import styles from "./sprintPlanningFilters.module.css";

interface SprintPlanningFiltersProps {
    overviewOpen: boolean;
    onCloseOverview: () => void;
    overviewType: string;
    onOverviewTypeChange: (value: string) => void;
    overviewStatus: string;
    onOverviewStatusChange: (value: string) => void;
    backlogOpen: boolean;
    onCloseBacklog: () => void;
    backlogStatus: string;
    onBacklogStatusChange: (value: string) => void;
}

export default function SprintPlanningFilters({
    overviewOpen,
    onCloseOverview,
    overviewType,
    onOverviewTypeChange,
    overviewStatus,
    onOverviewStatusChange,
    backlogOpen,
    onCloseBacklog,
    backlogStatus,
    onBacklogStatusChange,
}: SprintPlanningFiltersProps) {
    return (
        <>
            <Modal
                isOpen={overviewOpen}
                onClose={onCloseOverview}
                labelledBy="overview-filter-title"
                fixedLayout
                showCloseButton={false}
            >
                <div className={`${styles.filterDialog} ${modalStyles.content}`}>
                    <header className={modalStyles.header}>
                        <div className="form-title">
                            <h2 id="overview-filter-title">Filter backlog</h2>
                        </div>
                    </header>
                    <div className={`${styles.filterFields} ${modalStyles.scrollArea}`}>
                        <label>
                            Ticket type
                            <select
                                value={overviewType}
                                onChange={(event) => onOverviewTypeChange(event.target.value)}
                            >
                                <option value="">All types</option>
                                <option value="EPIC">Epic</option>
                                <option value="STORY">Story</option>
                                <option value="TASK">Task</option>
                                <option value="BUG">Bug</option>
                            </select>
                        </label>
                        <label>
                            Status
                            <select
                                value={overviewStatus}
                                onChange={(event) => onOverviewStatusChange(event.target.value)}
                            >
                                <option value="">All statuses</option>
                                <option value="TODO">To do</option>
                                <option value="IN_PROGRESS">In progress</option>
                                <option value="WAITING_FOR_QA">Waiting for QA</option>
                                <option value="IN_QA">In QA</option>
                                <option value="DONE">Done</option>
                            </select>
                        </label>
                    </div>
                    <footer className={`${styles.filterActions} ${modalStyles.footer}`}>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                                onOverviewTypeChange("");
                                onOverviewStatusChange("");
                            }}
                        >
                            Clear
                        </Button>
                        <div className={styles.filterActionGroup}>
                            <Button type="button" variant="secondary" onClick={onCloseOverview}>
                                Cancel
                            </Button>
                            <Button type="button" onClick={onCloseOverview}>Apply</Button>
                        </div>
                    </footer>
                </div>
            </Modal>

            <Modal
                isOpen={backlogOpen}
                onClose={onCloseBacklog}
                labelledBy="backlog-filter-title"
                fixedLayout
                showCloseButton={false}
            >
                <div className={`${styles.filterDialog} ${modalStyles.content}`}>
                    <header className={modalStyles.header}>
                        <div className="form-title">
                            <h2 id="backlog-filter-title">Filter sprint backlog</h2>
                        </div>
                    </header>
                    <div className={`${styles.filterFields} ${modalStyles.scrollArea}`}>
                        <label>
                            Status
                            <select
                                value={backlogStatus}
                                onChange={(event) => onBacklogStatusChange(event.target.value)}
                            >
                                <option value="">All statuses</option>
                                <option value="TODO">To do</option>
                                <option value="IN_PROGRESS">In progress</option>
                                <option value="WAITING_FOR_QA">Waiting for QA</option>
                                <option value="IN_QA">In QA</option>
                                <option value="DONE">Done</option>
                            </select>
                        </label>
                    </div>
                    <footer className={`${styles.filterActions} ${modalStyles.footer}`}>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onBacklogStatusChange("")}
                        >
                            Clear
                        </Button>
                        <div className={styles.filterActionGroup}>
                            <Button type="button" variant="secondary" onClick={onCloseBacklog}>
                                Cancel
                            </Button>
                            <Button type="button" onClick={onCloseBacklog}>Apply</Button>
                        </div>
                    </footer>
                </div>
            </Modal>
        </>
    );
}
