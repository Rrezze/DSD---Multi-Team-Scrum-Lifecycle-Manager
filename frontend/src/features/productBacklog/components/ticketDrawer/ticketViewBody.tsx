import type { ApiSprint } from "../../../sprintPlanning/sprintPlanningTypes";
import type { ApiTeam } from "../../../teams/teamsTypes";
import type { BacklogTicket } from "../../productBacklogTypes";
import TicketFields from "../../../../components/ticketDetails/ticketFields";
import styles from "./ticketDrawer.module.css";

interface TicketViewBodyProps {
    ticket: BacklogTicket;
    teams: ApiTeam[];
    sprints: ApiSprint[];
}

/** The read-only details of the ticket: the same fields as the pop-up of the other pages. */
export default function TicketViewBody({ ticket, teams, sprints }: TicketViewBodyProps) {
    return (
        <div className={styles.body}>
            <TicketFields
                ticket={ticket}
                teams={teams}
                sprints={sprints}
                showPriority
                truncateTeamNames
            />
        </div>
    );
}
