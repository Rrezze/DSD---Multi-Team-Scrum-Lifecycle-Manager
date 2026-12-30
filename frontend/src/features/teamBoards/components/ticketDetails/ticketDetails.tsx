import SharedViewTicket from "../../../../components/ticketDetails/viewTicket";
import type { TicketDetailsData } from "../../../../components/ticketDetails/viewTicket";
import type { ApiTeam } from "../../../teams/teamsTypes";
import type { BoardSprint, BoardTicket } from "../../teamBoardsTypes";

interface TicketDetailsProps {
    ticket: BoardTicket | null;
    teams: ApiTeam[];
    // The sprint of the board, which is the one of its tickets.
    sprint: BoardSprint | null;
    canEdit: boolean;
    onClose: () => void;
    onEdit: () => void;
}

export default function TicketDetails({
    ticket,
    teams,
    sprint,
    canEdit,
    onClose,
    onEdit,
}: TicketDetailsProps) {
    const sharedTicket: TicketDetailsData | null = ticket
        ? {
            id: ticket.id,
            type: ticket.type,
            title: ticket.title,
            description: ticket.description,
            estimate_points: ticket.estimatePoints,
            status: ticket.status,
            teams: ticket.teamIds,
            sprint: sprint?.id,
            completed_in_version_name: ticket.completedInVersionName,
            found_in_name: ticket.foundInName,
            teamNames: ticket.teamNames,
            priority_level: ticket.priority_level,
            parent: ticket.parent,
            parent_title: ticket.parentTitle,
            parent_type: ticket.parentType,
            assignee_names: ticket.assigneeNames,
            created_by_name: ticket.createdByName,
        }
        : null;

    return (
        <SharedViewTicket
            ticket={sharedTicket}
            teams={teams}
            sprints={sprint ? [sprint] : []}
            canEdit={canEdit}
            showPriority
            headerTitle={ticket ? `Ticket #${ticket.id}` : undefined}
            emptyEstimateLabel="Not estimated"
            onClose={onClose}
            onEdit={() => onEdit()}
        />
    );
}
