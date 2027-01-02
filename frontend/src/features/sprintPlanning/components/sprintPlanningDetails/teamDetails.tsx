import { useState, type DragEvent } from "react";

import Column from "../../../../components/column/column";
import TicketCard, {
    getTicketCardPriorityClass,
    TicketCardTitle,
    ticketCardStyles,
} from "../../../../components/ticketCard/ticketCard";
import { CloseIcon, SearchIcon } from "../../../../components/icons/Icons";
import type { BacklogTicket } from "../../../productBacklog/productBacklogTypes";
import { getTeamName, plannedPoints } from "../../sprintPlanningUtils";
import type { PlannedTicket, PlanningTeam, SprintStatus } from "../../sprintPlanningTypes";
import { formatLabel } from "../../../../utils/stringUtils";
import styles from "./sprintPlanningDetails.module.css";

interface TeamDetailsProps {
    teams: PlanningTeam[];
    allTeams: { id: number; name: string }[];
    myTeamId: number | null;
    plannedTickets: PlannedTicket[];
    isLoaded: boolean;
    planningLocked: boolean;
    sprintStatus: SprintStatus;
    canEditTeams: boolean;
    savingTicketIds: number[];
    onViewTicket: (ticket: BacklogTicket) => void;
    onRemoveTeamAssignment: (ticketId: number, teamId: number) => void;
    draggedTicketId: number | null;
    onDragStart: (ticketId: number, sourceTeamId: number | null) => void;
    onDragEnd: () => void;
    onAssignTicketToTeam: (
        ticketId: number,
        targetTeamId: number,
        sourceTeamId: number | null
    ) => Promise<boolean>;
    isDeveloper: boolean;
    developerTeamId: number | null;
}

export default function TeamDetails({
    teams,
    allTeams,
    myTeamId,
    plannedTickets,
    isLoaded,
    planningLocked,
    sprintStatus,
    canEditTeams,
    savingTicketIds,
    onViewTicket,
    onRemoveTeamAssignment,
    draggedTicketId,
    onDragStart,
    onDragEnd,
    onAssignTicketToTeam,
    isDeveloper,
    developerTeamId,
}: TeamDetailsProps) {
    const [search, setSearch] = useState("");
    const searchTerm = search.trim().toLowerCase();
    const filteredTeams = teams.filter((team) =>
        team.name.toLowerCase().includes(searchTerm)
    );
    const [dragOverTeamId, setDragOverTeamId] = useState<number | null>(null);

    const readDraggedTicket = (event: DragEvent<HTMLElement>) => {
        const ticketValue = event.dataTransfer.getData("text/plain");
        const ticketId = Number(ticketValue);
        if (!Number.isSafeInteger(ticketId)) return null;
        const sourceValue = event.dataTransfer.getData(
            "application/x-scrumflow-source-team-id"
        );
        const sourceTeamId = sourceValue ? Number(sourceValue) : null;
        if (sourceTeamId !== null && !Number.isSafeInteger(sourceTeamId)) return null;
        return { ticketId, sourceTeamId };
    };

    const isTargetInvalid = () => {
        if (draggedTicketId === null) return true;
        if (planningLocked || savingTicketIds.includes(draggedTicketId)) return true;
        return false;
    };

    const handleDragOver = (event: DragEvent<HTMLElement>, teamId: number) => {
        const dragged = readDraggedTicket(event);
        if (!dragged || isTargetInvalid()) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setDragOverTeamId(teamId);
    };

    const handleDrop = (
        event: DragEvent<HTMLElement>,
        targetTeamId: number
    ) => {
        const dragged = readDraggedTicket(event);
        if (!dragged || isTargetInvalid()) return;
        event.preventDefault();
        setDragOverTeamId(null);
        void onAssignTicketToTeam(
            dragged.ticketId,
            targetTeamId,
            dragged.sourceTeamId
        );
    };

    return (
        <Column
            title="Assigned Tickets"
            ariaLabel="Teams"
            className={styles.teamDetailsPanel}
            contentClassName={styles.teamDetailsContent}
            headerContent={
                <div className={styles.assignedTicketsHeader}>
                    <div className={styles.searchContainer}>
                        <span className={styles.searchIcon} aria-hidden="true">
                            <SearchIcon size={16} />
                        </span>
                        <input
                            className={styles.searchInput}
                            type="text"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search teams..."
                            aria-label="Search teams"
                        />
                        {search && (
                            <button
                                type="button"
                                className={styles.clearSearchButton}
                                onClick={() => setSearch("")}
                                aria-label="Clear team search"
                            >
                                <CloseIcon size={16} />
                            </button>
                        )}
                    </div>
                    <div className={styles.assignedTicketsHeading}>
                        <h2 id="teams-heading">Assigned Tickets</h2>
                        <p>Drag a ticket onto a lane to assign or move it</p>
                    </div>
                </div>
            }
        >
            <div className={styles.teamDetailsLayout}>
                {filteredTeams.map((team) => {
                    const assigned = plannedPoints(plannedTickets, team.id);
                    const capacity = team.capacity_points;
                    const completed = plannedTickets
                        .filter((item) => item.teamIds.includes(team.id) && item.ticket.status === "DONE")
                        .reduce((total, item) => total + (item.ticket.estimate_points ?? 0), 0);
                    const overCapacity = capacity !== null && assigned > capacity;
                    const teamTickets = plannedTickets.filter(({ teamIds }) =>
                        teamIds.includes(team.id)
                    );

                    return (
                        <div
                            className={[
                                styles.teamSwimlane,
                                dragOverTeamId === team.id ? styles.teamSwimlaneDragOver : "",
                                draggedTicketId !== null && isTargetInvalid()
                                    ? styles.teamSwimlaneDisabled
                                    : "",
                            ].filter(Boolean).join(" ")}
                            key={team.id}
                            onDragEnter={(event) => handleDragOver(event, team.id)}
                            onDragOver={(event) => handleDragOver(event, team.id)}
                            onDragLeave={(event) => {
                                if (
                                    event.relatedTarget instanceof Node
                                    && event.currentTarget.contains(event.relatedTarget)
                                ) return;
                                setDragOverTeamId((current) =>
                                    current === team.id ? null : current
                                );
                            }}
                            onDrop={(event) => handleDrop(event, team.id)}
                        >
                            <article className={styles.teamDetailCard}>
                                <div className={styles.teamInfoContent}>
                                    <strong title={team.name}>
                                        {team.name}
                                        {team.id === myTeamId && (
                                            <span className={styles.myTeamLabel}> (My Team)</span>
                                        )}
                                    </strong>
                                    <span>{teamTickets.length} tickets</span>
                                    {sprintStatus === "Planning" ? (
                                        <>
                                            <div className={styles.teamMetric}>
                                                <span>Assigned Load</span>
                                                <span className={overCapacity ? styles.overCapacity : ""}>
                                                    {assigned}/{capacity ?? "—"} pts
                                                </span>
                                            </div>
                                            <div className={styles.progressTrack}>
                                                <span
                                                    className={overCapacity ? styles.overCapacityBar : ""}
                                                    style={{
                                                        width: `${capacity
                                                            ? Math.min(assigned / capacity * 100, 100)
                                                            : assigned ? 100 : 0}%`,
                                                    }}
                                                />
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div className={styles.teamMetric}>
                                                <span>Progress</span>
                                                <span>{completed}/{assigned} pts</span>
                                            </div>
                                            <div className={styles.progressTrack}>
                                                <span
                                                    style={{
                                                        width: `${assigned ? Math.min(completed / assigned * 100, 100) : 0}%`,
                                                    }}
                                                />
                                            </div>
                                        </>
                                    )}
                                </div>
                            </article>
                            <section
                                className={styles.teamLane}
                                aria-label={`${team.name} assigned tickets`}
                            >
                                <div className={styles.teamLaneCards}>
                                    {teamTickets.map(({ ticket, teamIds }) => (
                                        <TicketCard
                                            as="article"
                                            key={ticket.id}
                                            className={styles.laneTicket}
                                            draggable={
                                                canEditTeams
                                                && !planningLocked
                                                && !savingTicketIds.includes(ticket.id)
                                                && (!isDeveloper || teamIds.includes(developerTeamId ?? -1))
                                            }
                                            onClick={() => onViewTicket(ticket)}
                                            onDragStart={(event) => {
                                                event.dataTransfer.setData("text/plain", String(ticket.id));
                                                event.dataTransfer.setData(
                                                    "application/x-scrumflow-source-team-id",
                                                    String(team.id)
                                                );
                                                event.dataTransfer.effectAllowed = "move";
                                                onDragStart(ticket.id, team.id);
                                            }}
                                            onDragEnd={onDragEnd}
                                        >
                                            <div className={ticketCardStyles.cardTop}>
                                                <span className={ticketCardStyles.ticketId}>#{ticket.id}</span>
                                                <span className={`${ticketCardStyles.typeBadge} ${styles[ticket.type.toLowerCase()]}`}>
                                                    {ticket.type}
                                                </span>
                                                {ticket.priority_level && (
                                                    <span className={`${ticketCardStyles.priorityBadge} ${getTicketCardPriorityClass(ticket.priority_level)}`}>
                                                        {formatLabel(ticket.priority_level)}
                                                    </span>
                                                )}
                                                {canEditTeams
                                                    && !planningLocked
                                                    && (
                                                        !isDeveloper
                                                        || team.id === developerTeamId
                                                        || teamIds.includes(developerTeamId ?? -1)
                                                    ) && (
                                                    <button
                                                        type="button"
                                                        className={styles.laneRemoveButton}
                                                        aria-label={`Remove ${ticket.title} from ${team.name}`}
                                                        disabled={savingTicketIds.includes(ticket.id)}
                                                        onClick={(event) => {
                                                            event.stopPropagation();
                                                            onRemoveTeamAssignment(ticket.id, team.id);
                                                        }}
                                                    >
                                                        ×
                                                    </button>
                                                )}
                                            </div>
                                            <div className={ticketCardStyles.cardMeta}>
                                                <strong className={ticketCardStyles.points}>
                                                    {ticket.estimate_points === null
                                                        ? "Not estimated"
                                                        : `${ticket.estimate_points} pts`}
                                                </strong>
                                                <span className={styles.statusBadge}>
                                                    {ticket.status.replace(/_/g, " ")}
                                                </span>
                                                {teamIds.length > 1 && (
                                                    <span
                                                        className={styles.sharedTicketMarker}
                                                        title={teamIds
                                                            .filter((teamId) => teamId !== team.id)
                                                            .map((teamId) => getTeamName(teamId, allTeams))
                                                            .join(", ")}
                                                    >
                                                        *
                                                    </span>
                                                )}
                                            </div>
                                            <TicketCardTitle title={ticket.title} />
                                        </TicketCard>
                                    ))}
                                    {isLoaded && teamTickets.length === 0 && (
                                        <p className={styles.emptyLane}>No tickets assigned to this team.</p>
                                    )}
                                </div>
                            </section>
                        </div>
                    );
                })}
                {isLoaded && !teams.length && (
                    <p className={styles.emptyState}>No teams assigned to this sprint.</p>
                )}
                {teams.length > 0 && !filteredTeams.length && (
                    <p className={styles.emptyState}>No teams match your search.</p>
                )}
            </div>
        </Column>
    );
}
