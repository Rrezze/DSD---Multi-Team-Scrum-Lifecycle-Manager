import { useState } from "react";
import type { PlannedTicket, PlanningTeam, SprintDraft } from "../../sprintPlanningTypes";
import type { BacklogTicket } from "../../../productBacklog/productBacklogTypes";
import IndividualSprintHeader from "./sprintPlanningHeader";
import SprintBacklog from "./sprintBacklog";
import TeamDetails from "./teamDetails";
import styles from "./sprintPlanningDetails.module.css";

interface SprintPlanningDetailsProps {
    sprint: SprintDraft;
    isLoaded: boolean;
    plannedTickets: PlannedTicket[];
    activeTeams: PlanningTeam[];
    availableTeams: PlanningTeam[];
    allTeams: { id: number; name: string }[];
    canViewTeamDetails: boolean;
    canManageSprints: boolean;
    canEditTeams: boolean;
    // Their teams can't be changed until the save is done.
    savingTicketIds: number[];
    canTogglePlanning: boolean;
    canDeleteSprint: boolean;
    planningLocked: boolean;
    backlogStatusFilter: string[];
    backlogFilterOpen: boolean;
    onCloseBacklogFilter: () => void;
    onBacklogStatusFilterChange: (value: string[]) => void;
    backlogTickets: PlannedTicket[];
    backlogTypeFilter: string[];
    onBacklogTypeFilterChange: (value: string[]) => void;
    backlogTeamFilter: string[];
    onBacklogTeamFilterChange: (value: string[]) => void;
    backlogEstimateFilter: string[];
    onBacklogEstimateFilterChange: (value: string[]) => void;
    backlogPriorityFilter: string[];
    onBacklogPriorityFilterChange: (value: string[]) => void;
    onBack: () => void;
    onTogglePlanning: () => void;
    onOpenFilter: () => void;
    onViewTicket: (ticket: BacklogTicket) => void;
    onOpenTeamAssignment: (ticketId: number, teamIds: number[]) => void;
    onRemoveTeamAssignment: (ticketId: number, teamId: number) => void;
    onAssignTicketToTeam: (
        ticketId: number,
        targetTeamId: number,
        sourceTeamId: number | null
    ) => Promise<boolean>;
    developerTeamId: number | null;
    isDeveloper: boolean;
    onEditSprint: () => void;
    onDeleteSprint: () => void;
}

export default function SprintPlanningDetails({
    sprint,
    isLoaded,
    plannedTickets,
    activeTeams,
    availableTeams,
    allTeams,
    canViewTeamDetails,
    canManageSprints,
    canEditTeams,
    savingTicketIds,
    canTogglePlanning,
    canDeleteSprint,
    planningLocked,
    backlogStatusFilter,
    backlogFilterOpen,
    onCloseBacklogFilter,
    onBacklogStatusFilterChange,
    backlogTickets,
    backlogTypeFilter,
    onBacklogTypeFilterChange,
    backlogTeamFilter,
    onBacklogTeamFilterChange,
    backlogEstimateFilter,
    onBacklogEstimateFilterChange,
    backlogPriorityFilter,
    onBacklogPriorityFilterChange,
    onBack,
    onTogglePlanning,
    onOpenFilter,
    onViewTicket,
    onOpenTeamAssignment,
    onRemoveTeamAssignment,
    onAssignTicketToTeam,
    developerTeamId,
    isDeveloper,
    onEditSprint,
    onDeleteSprint,
}: SprintPlanningDetailsProps) {
    const [isBacklogCollapsed, setIsBacklogCollapsed] = useState(false);
    const [draggedTicketId, setDraggedTicketId] = useState<number | null>(null);

    return (
        <>
            <IndividualSprintHeader
                sprint={sprint}
                isLoaded={isLoaded}
                plannedTickets={plannedTickets}
                canManageSprints={canManageSprints}
                canTogglePlanning={canTogglePlanning}
                canDeleteSprint={canDeleteSprint}
                planningLocked={planningLocked}
                onBack={onBack}
                onTogglePlanning={onTogglePlanning}
                onEditSprint={onEditSprint}
                onDeleteSprint={onDeleteSprint}
            />
            <div className={[
                canViewTeamDetails ? styles.individualGrid : styles.individualGridSingleColumn,
                isBacklogCollapsed ? styles.individualGridBacklogCollapsed : "",
            ].filter(Boolean).join(" ")}>
                <SprintBacklog
                    isCollapsed={isBacklogCollapsed}
                    onToggleCollapse={() => setIsBacklogCollapsed((collapsed) => !collapsed)}
                    displayedTickets={backlogTickets}
                    typeFilter={backlogTypeFilter}
                    onTypeFilterChange={onBacklogTypeFilterChange}
                    teamFilter={backlogTeamFilter}
                    onTeamFilterChange={onBacklogTeamFilterChange}
                    estimateFilter={backlogEstimateFilter}
                    onEstimateFilterChange={onBacklogEstimateFilterChange}
                    priorityFilter={backlogPriorityFilter}
                    onPriorityFilterChange={onBacklogPriorityFilterChange}
                    plannedTickets={plannedTickets}
                    isLoaded={isLoaded}
                    availableTeams={availableTeams}
                    allTeams={allTeams}
                    canEditTeams={canEditTeams}
                    savingTicketIds={savingTicketIds}
                    planningLocked={planningLocked}
                    statusFilter={backlogStatusFilter}
                    filterOpen={backlogFilterOpen}
                    onCloseFilter={onCloseBacklogFilter}
                    onStatusFilterChange={onBacklogStatusFilterChange}
                    onOpenFilter={onOpenFilter}
                    onViewTicket={onViewTicket}
                    onOpenTeamAssignment={onOpenTeamAssignment}
                    onRemoveTeamAssignment={onRemoveTeamAssignment}
                    onDragStart={(ticketId) => {
                        setDraggedTicketId(ticketId);
                    }}
                    isDeveloper={isDeveloper}
                    developerTeamId={developerTeamId}
                    onDragEnd={() => {
                        setDraggedTicketId(null);
                    }}
                />
                {canViewTeamDetails && (
                    <TeamDetails
                        teams={activeTeams}
                        allTeams={allTeams}
                        myTeamId={developerTeamId}
                        plannedTickets={plannedTickets}
                        isLoaded={isLoaded}
                        planningLocked={planningLocked}
                        sprintStatus={sprint.status}
                        canEditTeams={canEditTeams}
                        savingTicketIds={savingTicketIds}
                        onViewTicket={onViewTicket}
                        onRemoveTeamAssignment={onRemoveTeamAssignment}
                        draggedTicketId={draggedTicketId}
                        onDragStart={(ticketId) => {
                            setDraggedTicketId(ticketId);
                        }}
                        onDragEnd={() => {
                            setDraggedTicketId(null);
                        }}
                        onAssignTicketToTeam={onAssignTicketToTeam}
                        isDeveloper={isDeveloper}
                        developerTeamId={developerTeamId}
                    />
                )}
            </div>
        </>
    );
}

