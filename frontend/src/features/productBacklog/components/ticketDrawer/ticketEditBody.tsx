import type { ApiSprint } from "../../../sprintPlanning/sprintPlanningTypes";
import type { BacklogTicket } from "../../productBacklogTypes";
import TicketForm, { type EditTicketFormPayload } from "../../../../components/ticketEdit/ticketForm";
import type { FormStatus } from "../../../../components/unsavedChanges/useUnsavedChanges";
import styles from "./ticketDrawer.module.css";

// What the page passes on to the form
export interface TicketEditOptions {
    // The possible parents
    tickets: BacklogTicket[];
    isLoadingSprints: boolean;
    sprintsError: string;
    onSave: (ticketId: number, payload: EditTicketFormPayload) => Promise<void>;
    onCancel: () => void;
    onStatusChange: (status: FormStatus) => void;
}

interface TicketEditBodyProps extends TicketEditOptions {
    ticket: BacklogTicket;
    sprints: ApiSprint[];
}

/** The form to edit the ticket: the same as the pop-up of the other pages. */
export default function TicketEditBody({ ticket, ...options }: TicketEditBodyProps) {
    return (
        <TicketForm
            {...options}
            // The parent can be missing in the list, e.g. when it's in the archive.
            ticket={{
                ...ticket,
                parentTitle: ticket.parent_title,
                parentType: ticket.parent_type,
            }}
            showPriority
            showSprint
            showAssignees
            truncateTeamNames
            estimateRequired={false}
            layout={{ form: styles.form, body: styles.body, footer: styles.footer }}
        />
    );
}
