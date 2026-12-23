import { useState } from "react";

import { getTicketDetail } from "../../../productBacklog/productBacklogApi";
import TicketDetails from "../../../../components/ticketDetails/viewTicket";
import type { OverviewTeam, SharedTicket } from "../../crossTeamOverviewTypes";
import styles from "./sharedTickets.module.css";

interface SharedTicketsProps {
    finished: boolean;
    tickets: SharedTicket[];
    teams: OverviewTeam[];
}

export default function SharedTickets({ tickets, teams, finished }: SharedTicketsProps) {
    const [selected, setSelected] = useState<SharedTicket | null>(null);
    const [openingId, setOpeningId] = useState<number | null>(null);
    const [error, setError] = useState("");

    const openTicket = async (ticket: SharedTicket) => {
        setError("");
        // The individual endpoint returns today's state, even for carried-over tickets.
        if (finished) {
            setSelected(ticket);
            return;
        }

        setOpeningId(ticket.id);
        try {
            setSelected(await getTicketDetail(ticket.id));
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Failed to load ticket details.");
        } finally {
            setOpeningId(null);
        }
    };
    const teamName = (id: number) => teams.find(team => team.id === id)?.name ?? "Unknown team";

    return (
        <section className={styles.panel}>
            <header>
                <h2>Shared tickets</h2>
                <span>{tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}</span>
            </header>
            <p>Tickets assigned to more than one team, marked with * on team boards.</p>
            {error && <p role="alert">{error}</p>}
            {openingId !== null && <p role="status">Loading ticket #{openingId}...</p>}
            <div className={styles.list}>
                {tickets.map(ticket => (
                    <button type="button" className={styles.row} key={ticket.id}
                        disabled={openingId !== null}
                        onClick={() => void openTicket(ticket)}>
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
                {!tickets.length && <p>No shared tickets in this sprint.</p>}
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
