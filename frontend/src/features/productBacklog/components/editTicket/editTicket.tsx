import type { BacklogTicket } from "../../productBacklogTypes";
import LoadingSpinner from "../../../../components/loadingSpinner/loadingSpinner";
import Notification from "../../../../components/notification/notification";
import SharedEditTicket from "../../../../components/ticketEdit/editTicket";

interface EditTicketProps {
    ticket: BacklogTicket | null;
    tickets: BacklogTicket[];
    isLoading: boolean;
    error: string;
    onClose: () => void;
    onSuccess: () => void;
}

export default function EditTicket({
    ticket,
    tickets,
    isLoading,
    error,
    onClose,
    onSuccess,
}: EditTicketProps) {
    if (!ticket && !isLoading) {
        return <Notification type="error" message={error} />;
    }

    return (
        <>
            {ticket && (
                <SharedEditTicket
                    ticket={ticket}
                    tickets={tickets}
                    showPriority
                    truncateTeamNames
                    estimateRequired={false}
                    onClose={onClose}
                    onSuccess={onSuccess}
                />
            )}
            {isLoading && (
                <LoadingSpinner overlay label="Loading ticket details..." />
            )}
        </>
    );
}
