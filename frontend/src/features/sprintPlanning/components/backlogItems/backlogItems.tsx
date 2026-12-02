import { useState, type DragEvent } from "react";

import type { BacklogTicket } from "../../../productBacklog/productBacklogTypes";
import type { PlanningTeam } from "../../sprintPlanningTypes";
import { SprintTickets } from "../sprintTickets/sprintTickets";
import styles from "./backlogItems.module.css";

interface BacklogItemsProps {
    tickets: BacklogTicket[];
    teams: PlanningTeam[];
    search: string;
    isLoading: boolean;
    canPlan?: boolean;
    onSearchChange: (search: string) => void;
    onAddTicket: (ticket: BacklogTicket, teamIds: number[]) => void;
    onDropTicket: (ticketId: number) => void;
}

export function BacklogItems({
    tickets,
    teams,
    search,
    isLoading,
    canPlan = true,
    onSearchChange,
    onAddTicket,
    onDropTicket,
}: BacklogItemsProps) {
    const [ticketForTeamSelection, setTicketForTeamSelection] = useState<number | null>(null);
    const [teamSearch, setTeamSearch] = useState("");
    const [selectedTeamIds, setSelectedTeamIds] = useState<number[]>([]);

    const handleDrop = (event: DragEvent<HTMLElement>) => {
        if (!canPlan) return;
        event.preventDefault();
        const ticketId = Number(event.dataTransfer.getData("text/plain"));
        if (Number.isInteger(ticketId)) {
            onDropTicket(ticketId);
        }
    };

    const openTeamSelection = (ticket: BacklogTicket) => {
        setTicketForTeamSelection(ticket.id);
        setTeamSearch("");
        setSelectedTeamIds(ticket.teams);
    };

    const closeTeamSelection = () => {
        setTicketForTeamSelection(null);
        setTeamSearch("");
    };

    return (
        <section
            className={styles.panel}
            aria-labelledby="backlog-heading"
            onDragOver={canPlan ? (event) => event.preventDefault() : undefined}
            onDrop={canPlan ? handleDrop : undefined}
        >
            <div className={styles.panelHeading}>
                <div>
                    <h2 id="backlog-heading">Backlog items</h2>
                    <p>Available tickets, ordered by priority</p>
                </div>
                <span className={styles.countBadge}>{tickets.length}</span>
            </div>
            <label className={styles.searchBox}>
                <span aria-hidden="true">⌕</span>
                <input
                    type="search"
                    placeholder="Search backlog…"
                    value={search}
                    onChange={(event) => onSearchChange(event.target.value)}
                    aria-label="Search backlog tickets"
                />
            </label>
            {isLoading ? (
                <p className={styles.loadingState}>Loading backlog…</p>
            ) : (
                <div className={styles.ticketList}>
                    {tickets.map((ticket) => {
                        const filteredTeams = teams.filter((team) =>
                            team.name.toLowerCase().includes(teamSearch.trim().toLowerCase())
                        );
                        const isSelectingTeams = ticketForTeamSelection === ticket.id;

                        return (
                            <div className={styles.ticketEntry} key={ticket.id}>
                                <SprintTickets
                                    ticket={ticket}
                                    teams={teams.filter((team) => ticket.teams.includes(team.id))}
                                    variant="backlog"
                                    canDrag={canPlan}
                                    onAdd={canPlan ? () => openTeamSelection(ticket) : undefined}
                                />
                                {canPlan && isSelectingTeams && (
                                    <div
                                        className={styles.teamPicker}
                                        role="group"
                                        aria-label={`Assign teams for ${ticket.title}`}
                                    >
                                        <label className={styles.teamSearchBox}>
                                            <span>Search teams</span>
                                            <input
                                                type="search"
                                                value={teamSearch}
                                                onChange={(event) => setTeamSearch(event.target.value)}
                                                aria-label={`Search teams for ${ticket.title}`}
                                            />
                                        </label>
                                        <div className={styles.teamOptions}>
                                            {filteredTeams.map((team) => {
                                                const isSelected = selectedTeamIds.includes(team.id);
                                                const isDisabled = !team.is_active
                                                    && !ticket.teams.includes(team.id);

                                                return (
                                                    <label key={team.id} className={styles.teamOption}>
                                                        <input
                                                            type="checkbox"
                                                            checked={isSelected}
                                                            disabled={isDisabled}
                                                            onChange={(event) => {
                                                                setSelectedTeamIds((current) =>
                                                                    event.target.checked
                                                                        ? [...current, team.id]
                                                                        : current.filter((id) => id !== team.id)
                                                                );
                                                            }}
                                                        />
                                                        <span>{team.name}</span>
                                                        {!team.is_active && <span>(Inactive)</span>}
                                                    </label>
                                                );
                                            })}
                                            {filteredTeams.length === 0 && (
                                                <p className={styles.noTeams}>No teams found.</p>
                                            )}
                                        </div>
                                        <div className={styles.teamPickerActions}>
                                            {selectedTeamIds.length === 0 && (
                                                <span className={styles.teamRequired}>
                                                    Select at least one team to continue.
                                                </span>
                                            )}
                                            <button type="button" onClick={closeTeamSelection}>
                                                Cancel
                                            </button>
                                            <button
                                                type="button"
                                                disabled={selectedTeamIds.length === 0}
                                                onClick={() => {
                                                    onAddTicket(ticket, selectedTeamIds);
                                                    closeTeamSelection();
                                                }}
                                            >
                                                Add to sprint
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                    {!tickets.length && (
                        <p className={styles.emptyState}>
                            {search ? "No tickets match your search." : "No tickets left in the backlog."}
                        </p>
                    )}
                </div>
            )}
        </section>
    );
}
