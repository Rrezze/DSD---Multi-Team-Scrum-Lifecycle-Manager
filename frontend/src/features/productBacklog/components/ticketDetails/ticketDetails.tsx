import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import Button from "../../../../components/button/Button";
import SharedViewTicket from "../../../../components/ticketDetails/viewTicket";
import type { ApiTeam } from "../../../teams/teamsTypes";
import type { BacklogTicket } from "../../productBacklogTypes";

interface TicketDetailsProps {
    ticket: BacklogTicket | null;
    teams: ApiTeam[];
    canEdit: boolean;
    isLoading: boolean;
    error: string;
    onClose: () => void;
    onEdit: (ticket: BacklogTicket) => void;
}

export default function TicketDetails({
    ticket,
    teams,
    canEdit,
    isLoading,
    error,
    onClose,
    onEdit,
}: TicketDetailsProps) {
    if (isLoading || !ticket) {
        return (
            <Modal
                isOpen
                onClose={onClose}
                labelledBy="ticket-details-status-title"
                fixedLayout
                showCloseButton={false}
            >
                <div className={modalStyles.content}>
                    <header className={modalStyles.header}>
                        <div className="form-title">
                            <h2 id="ticket-details-status-title">
                                Ticket Details
                            </h2>
                        </div>
                    </header>
                    <div className={modalStyles.scrollArea}>
                        {isLoading ? (
                            <p role="status">Loading ticket details...</p>
                        ) : (
                            <p role="alert">{error}</p>
                        )}
                    </div>
                    <footer className={modalStyles.footer}>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={onClose}
                        >
                            Cancel
                        </Button>
                    </footer>
                </div>
            </Modal>
        );
    }

    return (
        <SharedViewTicket
            ticket={ticket}
            teams={teams}
            canEdit={canEdit}
            showPriority
            truncateTeamNames
            onClose={onClose}
            onEdit={onEdit}
        />
    );
}
