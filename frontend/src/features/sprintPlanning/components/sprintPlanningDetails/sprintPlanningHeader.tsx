import { useState } from "react";

import { EditIcon, MoreHorizontalIcon, TrashIcon } from "../../../../components/icons/Icons";
import type { PlannedTicket, SprintDraft } from "../../sprintPlanningTypes";
import { formatSprintDate } from "../../sprintPlanningUtils";
import styles from "./sprintPlanningDetails.module.css";

interface SprintPlanningHeaderProps {
    sprint: SprintDraft;
    plannedTickets: PlannedTicket[];
    totalCapacity: number;
    canManageSprints: boolean;
    canTogglePlanning: boolean;
    canDeleteSprint: boolean;
    planningLocked: boolean;
    isLoaded: boolean;
    onBack: () => void;
    onTogglePlanning: () => void;
    onEditSprint: () => void;
    onDeleteSprint: () => void;
}

export default function SprintPlanningHeader({
    sprint,
    plannedTickets,
    totalCapacity,
    isLoaded,
    canManageSprints,
    canTogglePlanning,
    canDeleteSprint,
    planningLocked,
    onBack,
    onTogglePlanning,
    onEditSprint,
    onDeleteSprint,
}: SprintPlanningHeaderProps) {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const formatPoints = new Intl.NumberFormat("en-GB");
    const planned = plannedTickets.reduce(
        (total, item) => total + (item.ticket.estimate_points ?? 0),
        0
    );
    const assigned = plannedTickets
        .filter((item) => item.teamIds.length > 0)
        .reduce((total, item) => total + (item.ticket.estimate_points ?? 0), 0);
    const completed = plannedTickets
        .filter((item) => item.ticket.status === "DONE")
        .reduce((total, item) => total + (item.ticket.estimate_points ?? 0), 0);
    const showSprintLifecycleStatus = sprint.status !== "Planning";

    const getProgressWidth = (value: number, total: number) =>
        isLoaded && total > 0 ? `${Math.min((value / total) * 100, 100)}%` : "0%";

    return (
        <header className={styles.individualHeader}>
            <button type="button" className={styles.backButton} onClick={onBack}>
                ‹ Back to Planning Overview
            </button>
            <div className={styles.individualTitleRow}>
                <div>
                    <h1>{sprint.name}</h1>
                    <p>{formatSprintDate(sprint.startDate)} - {formatSprintDate(sprint.endDate)}</p>
                </div>
                <div className={styles.sprintActions}>
                    {showSprintLifecycleStatus && (
                        <span className={styles.sprintStatus}>{sprint.status}</span>
                    )}
                    <span className={`${styles.planningState} ${planningLocked
                        ? styles.planningStateClosed
                        : styles.planningStateOpen}`}>
                        {planningLocked ? "Planning Closed" : "Planning"}
                    </span>
                    {canTogglePlanning && (
                        <button
                            type="button"
                            className={planningLocked ? styles.openPlanning : styles.closePlanning}
                            onClick={onTogglePlanning}
                        >
                            {planningLocked ? "Open Planning" : "Close Planning"}
                        </button>
                    )}
                    {canManageSprints && (
                        <div className={styles.menuWrap}>
                            <button
                                type="button"
                                className={styles.moreButton}
                                onClick={() => setIsMenuOpen((open) => !open)}
                                aria-label="Sprint options"
                                aria-expanded={isMenuOpen}
                                aria-haspopup="true"
                            >
                                <MoreHorizontalIcon size={18} />
                            </button>
                            {isMenuOpen && (
                                <div className={styles.actionMenu}>
                                    <button
                                        type="button"
                                        className={styles.iconAction}
                                        onClick={() => {
                                            setIsMenuOpen(false);
                                            onEditSprint();
                                        }}
                                        aria-label="Edit sprint"
                                        title="Edit sprint"
                                    >
                                        <EditIcon size={17} />
                                    </button>
                                    {canDeleteSprint && (
                                        <button
                                            type="button"
                                            className={`${styles.iconAction} ${styles.deleteAction}`}
                                            onClick={() => {
                                                setIsMenuOpen(false);
                                                onDeleteSprint();
                                            }}
                                            aria-label="Delete sprint"
                                            title="Delete sprint"
                                        >
                                            <TrashIcon size={17} />
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
            {/* While planning is open the load matters, once it is closed the progress does. */}
            <div className={styles.progressSummary}>
                {!planningLocked && (
                    <>
                        <div>
                            <div className={styles.progressMetric}>
                                <span>Planned/Capacity</span>
                                <strong>
                                    {isLoaded
                                        ? `${formatPoints.format(planned)} / ${formatPoints.format(totalCapacity)} pts`
                                        : "–"}
                                </strong>
                            </div>
                            <div className={styles.progressTrack}>
                                <span style={{ width: getProgressWidth(planned, totalCapacity) }} />
                            </div>
                        </div>
                        <div>
                            <div className={styles.progressMetric}>
                                <span>Assigned/Planned</span>
                                <strong>
                                    {isLoaded
                                        ? `${formatPoints.format(assigned)} / ${formatPoints.format(planned)} pts`
                                        : "–"}
                                </strong>
                            </div>
                            <div className={styles.progressTrack}>
                                <span style={{ width: getProgressWidth(assigned, planned) }} />
                            </div>
                        </div>
                    </>
                )}
                {planningLocked && (
                    <div>
                        <div className={styles.progressMetric}>
                            <span>Done/Planned</span>
                            <strong>
                                {isLoaded
                                    ? `${formatPoints.format(completed)} / ${formatPoints.format(planned)} pts`
                                    : "–"}
                            </strong>
                        </div>
                        <div className={styles.progressTrack}>
                            <span style={{ width: getProgressWidth(completed, planned) }} />
                        </div>
                    </div>
                )}
            </div>
        </header>
    );
}
