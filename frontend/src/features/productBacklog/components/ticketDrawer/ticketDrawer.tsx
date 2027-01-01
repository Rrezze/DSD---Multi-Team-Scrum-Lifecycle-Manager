import { useEffect } from "react";

import type { BacklogTicket, TicketDetailMode } from "../../productBacklogTypes";
import type { ApiSprint } from "../../../sprintPlanning/sprintPlanningTypes";
import type { ApiTeam } from "../../../teams/teamsTypes";
import Button from "../../../../components/button/Button";
import { EditIcon, PanelRightCloseIcon, TrashIcon } from "../../../../components/icons/Icons";
import LoadingSpinner from "../../../../components/loadingSpinner/loadingSpinner";
import { useTuckedSidebar } from "../../../../layouts/mainLayout/sidebarContext";
import TicketEditBody, { type TicketEditOptions } from "./ticketEditBody";
import { belongsToView } from "../../productBacklogUtils";
import TicketViewBody from "./ticketViewBody";
import styles from "./ticketDrawer.module.css";

interface TicketDrawerProps {
    // The clicked row, known before the details arrive
    ticket: BacklogTicket;
    detail: BacklogTicket | null;
    teams: ApiTeam[];
    sprints: ApiSprint[];
    mode: TicketDetailMode;
    // The page shows the archive (Done tickets) instead of the backlog
    archiveMode: boolean;
    edit: TicketEditOptions;
    error: string;
    // False while a pop-up is open over the page
    closeOnEscape: boolean;
    onClose: () => void;
    // Missing when the user can't do it
    onEdit?: (ticket: BacklogTicket) => void;
    onDelete?: (ticket: BacklogTicket) => void;
}

export default function TicketDrawer({
    ticket,
    detail,
    teams,
    sprints,
    mode,
    archiveMode,
    edit,
    error,
    closeOnEscape,
    onClose,
    onEdit,
    onDelete,
}: TicketDrawerProps) {
    const isEditing = mode === "edit";
    // Someone changed its status while it was open: its row is not in this page anymore
    const hasMoved = detail !== null && !belongsToView(detail, archiveMode);
    useTuckedSidebar(true);

    useEffect(() => {
        if (!closeOnEscape) return;

        // On window, so it runs after the listeners on document: an open filter
        // or a keyboard drag uses Esc first and marks it with preventDefault.
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape" && !event.defaultPrevented) onClose();
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [closeOnEscape, onClose]);

    return (
        <aside className={styles.drawer} aria-labelledby="ticket-drawer-title">
            <header className={styles.header}>
                <div className={styles.titleRow}>
                    <h2 id="ticket-drawer-title" className={styles.title}>
                        {isEditing ? "Edit" : "View"} Ticket #{ticket.id}
                    </h2>
                    {!isEditing && onEdit && (
                        <Button
                            type="button"
                            className={styles.iconButton}
                            aria-label="Edit Ticket"
                            title="Edit Ticket"
                            onClick={() => onEdit(ticket)}
                        >
                            <EditIcon size={18} />
                        </Button>
                    )}
                    {!isEditing && onDelete && (
                        <Button
                            type="button"
                            variant="secondary"
                            className={`${styles.iconButton} ${styles.deleteButton}`}
                            aria-label={`Delete ticket #${ticket.id}`}
                            title="Delete ticket"
                            onClick={() => onDelete(detail ?? ticket)}
                        >
                            <TrashIcon size={18} />
                        </Button>
                    )}
                    <Button
                        type="button"
                        variant="secondary"
                        className={`${styles.iconButton} ${styles.hideButton}`}
                        aria-label="Hide ticket details"
                        title="Hide"
                        onClick={onClose}
                    >
                        <PanelRightCloseIcon size={18} />
                    </Button>
                </div>
                {detail && (
                    <p className={styles.creator}>
                        Created by: {detail.created_by_name ?? "-"}
                    </p>
                )}
            </header>

            {error && <p className={styles.error} role="alert">{error}</p>}
            {hasMoved && !error && (
                <p className={styles.notice} role="status">
                    This ticket has been moved {archiveMode ? "back to the product backlog" : "to the archive"}.
                </p>
            )}

            {/* A new key starts every ticket from the top. */}
            {isEditing && detail && (
                <TicketEditBody
                    key={ticket.id}
                    {...edit}
                    ticket={detail}
                    sprints={sprints}
                />
            )}
            {!isEditing && detail && (
                <TicketViewBody
                    key={ticket.id}
                    ticket={detail}
                    teams={teams}
                    sprints={sprints}
                />
            )}
            {!isEditing && !detail && !error && (
                <div className={styles.loading}>
                    <LoadingSpinner label="Loading ticket details..." />
                </div>
            )}
        </aside>
    );
}
