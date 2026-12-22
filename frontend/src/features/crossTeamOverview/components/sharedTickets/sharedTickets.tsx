import { useState } from "react";

import TicketDetails from "../../../../components/ticketDetails/viewTicket";
import type { OverviewTeam, SharedTicket } from "../../crossTeamOverviewTypes";
import styles from "./sharedTickets.module.css";

interface SharedTicketsProps {
    tickets: SharedTicket[];
    teams: OverviewTeam[];
}

export default function SharedTickets({ tickets, teams }: SharedTicketsProps) {
    const [selected, setSelected] = useState<SharedTicket | null>(null);
    const shared = tickets.filter(ticket => ticket.teams.length > 1);
    const teamName = (id: number) => teams.find(team => team.id === id)?.name ?? "Unknown team";

    return (
        <section className={styles.panel}>
            <header>
                <h2>Shared tickets</h2>
                <span>{shared.length} {shared.length === 1 ? "ticket" : "tickets"}</span>
            </header>
            <p>Tickets assigned to more than one team, marked with * on team boards.</p>
            <div className={styles.list}>
                {shared.map(ticket => (
                    <button type="button" className={styles.row} key={ticket.id}
                        onClick={() => setSelected(ticket)}>
                        <span className={styles[ticket.type]}>{ticket.type}</span>
                        <span className={styles.id}>#{ticket.id}</span>
                        <strong>{ticket.title}</strong>
                        <span className={styles.teams}>
                            {ticket.teams.map(id => <span key={id}>{teamName(id)}</span>)}
                        </span>
                        <span className={styles.status}>
                            <span>{ticket.status === "TODO" ? "TO DO" : ticket.status.replaceAll("_", " ")}</span>
                            {ticket.outcome && <small>{ticket.outcome}</small>}
                        </span>
                        <b>{ticket.estimate_points === null ? "—" : `${ticket.estimate_points} pts`}</b>
                    </button>
                ))}
                {!shared.length && <p>No shared tickets in this sprint.</p>}
            </div>
            {selected && (
                <TicketDetails
                    ticket={{ ...selected, teamNames: selected.teams.map(teamName) }}
                    teams={[]}
                    onClose={() => setSelected(null)}
                    onEdit={() => {}}
                />
            )}
        </section>
    );
}
