import type { ApiSprint } from "../../../sprintPlanning/sprintPlanningTypes";
import type { ApiTeam } from "../../../teams/teamsTypes";
import type { BacklogTicket } from "../../productBacklogTypes";
import LoadingSpinner from "../../../../components/loadingSpinner/loadingSpinner";
import Notification from "../../../../components/notification/notification";
import SharedViewTicket from "../../../../components/ticketDetails/viewTicket";

interface TicketDetailsProps {
    ticket: BacklogTicket | null;
    teams: ApiTeam[];
    sprints: ApiSprint[];
    canEdit: boolean;
    isLoading: boolean;
    error: string;
    onClose: () => void;
    onEdit: (ticket: BacklogTicket) => void;
}

export default function TicketDetails({
    ticket,
    teams,
    sprints,
    canEdit,
    isLoading,
    error,
    onClose,
    onEdit,
}: TicketDetailsProps) {
    if (!ticket && !isLoading) {
        return <Notification type="error" message={error} />;
    }

    return (
        <>
            {ticket && (
                <SharedViewTicket
                    ticket={ticket}
                    teams={teams}
                    sprints={sprints}
                    canEdit={canEdit}
                    showPriority
                    truncateTeamNames
                    onClose={onClose}
                    onEdit={onEdit}
                />
            )}
            {/* With a ticket the window is already open, so it refreshes quietly. */}
            {isLoading && !ticket && (
                <LoadingSpinner overlay label="Loading ticket details..." />
            )}
        </>
    );
}
