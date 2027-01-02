import { useState } from "react";

import { getTicketDetail } from "../../../productBacklog/productBacklogApi";
import TicketCard, {
    TicketCardTitle,
    ticketCardStyles,
} from "../../../../components/ticketCard/ticketCard";
import TicketDetails from "../../../../components/ticketDetails/viewTicket";
import { trackAction } from "../../../../services/pendingActions";
import type { OverviewTeam, OverviewTicket } from "../../crossTeamOverviewTypes";
import styles from "./sharedTickets.module.css";

interface SharedTicketsProps {
    finished: boolean;
    isUpdating: boolean;
    tickets: OverviewTicket[];
    teams: OverviewTeam[];
    sprints: { id: number; name: string }[];
}

export default function SharedTickets({ tickets, teams, sprints, finished, isUpdating }: SharedTicketsProps) {
    const [selected, setSelected] = useState<OverviewTicket | null>(null);
    const [openingId, setOpeningId] = useState<number | null>(null);
    const [error, setError] = useState("");

    const openTicket = async (ticket: OverviewTicket) => {
        if (isUpdating || openingId !== null) return;
        setError("");
        // The individual endpoint returns today's state, even for carried-over tickets.
        if (finished) {
            setSelected(ticket);
            return;
        }

        setOpeningId(ticket.id);
        try {
            setSelected(await trackAction(getTicketDetail(ticket.id)));
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Failed to load ticket details.");
        } finally {
            setOpeningId(null);
        }
    };
    const sectionTitle = finished ? "Sprint tickets" : "Shared tickets";
    const teamName = (id: number) => teams.find(team => team.id === id)?.name ?? "Unknown team";

    return (
        <>
            <section className={styles.panel}>
                <header>
                    <h2>{sectionTitle}</h2>
                    <span>{tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}</span>
                </header>
                <p>{finished
                    ? "All tickets that were in this sprint, including their recorded outcomes."
                    : "Tickets assigned to more than one team."}</p>
                {error && <p role="alert">{error}</p>}
                <fieldset
                    className={styles.list}
                    aria-label={sectionTitle}
                    aria-busy={openingId !== null}
                    disabled={isUpdating || openingId !== null}
                >
                    {tickets.map(ticket => {
                        const status = ticket.status === "TODO" ? "TO DO" : ticket.status.replaceAll("_", " ");
                        const points = ticket.estimate_points === null ? "—" : `${ticket.estimate_points} pts`;
                        const pointsLabel = ticket.estimate_points === null
                            ? "not estimated"
                            : `${ticket.estimate_points} points`;

                        return (
                            <TicketCard
                                key={ticket.id}
                                as="button"
                                className={styles.row}
                                draggable={false}
                                ariaLabel={`#${ticket.id} ${ticket.title}, ${ticket.type}, ${ticket.teams.map(teamName).join(", ") || "Unassigned"}, ${status}, ${pointsLabel}${ticket.outcome ? `, ${ticket.outcome}` : ""}`}
                                onClick={() => void openTicket(ticket)}
                            >
                                <span className={`${ticketCardStyles.typeBadge} ${styles[ticket.type]}`}>{ticket.type}</span>
                                <span className={ticketCardStyles.ticketId}>#{ticket.id}</span>
                                <TicketCardTitle title={ticket.title} className={styles.title} />
                                <span className={styles.teams}>
                                    {ticket.teams.length
                                        ? ticket.teams.map(id => <span key={id}>{teamName(id)}</span>)
                                        : <span>Unassigned</span>}
                                </span>
                                <span className={styles.status}>
                                    <span>{status}</span>
                                    {ticket.outcome && <small>{ticket.outcome}</small>}
                                </span>
                                <strong className={`${ticketCardStyles.points} ${styles.points}`}>{points}</strong>
                            </TicketCard>
                        );
                    })}
                    {!tickets.length && <p>{finished ? "No tickets in this sprint." : "No shared tickets in this sprint."}</p>}
                </fieldset>
            </section>
            {selected && !isUpdating && (
                <TicketDetails
                    ticket={{ ...selected, teamNames: selected.teams.map(teamName) }}
                    teams={[]}
                    sprints={sprints}
                    showPriority
                    onClose={() => setSelected(null)}
                    onEdit={() => {}}
                />
            )}
        </>
    );
}
