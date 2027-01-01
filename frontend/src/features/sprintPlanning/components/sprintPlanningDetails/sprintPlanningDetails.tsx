import type { PlannedTicket, PlanningTeam, SprintDraft } from "../../sprintPlanningTypes";
import type { BacklogTicket } from "../../../productBacklog/productBacklogTypes";
import IndividualSprintHeader from "./sprintPlanningHeader";
import SprintBacklog from "./sprintBacklog";
import TeamDetails from "./teamDetails";
import styles from "./sprintPlanningDetails.module.css";

interface SprintPlanningDetailsProps {
    sprint: SprintDraft;
    isLoaded: boolean;
    isFiltering: boolean;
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
    onEditSprint: () => void;
    onDeleteSprint: () => void;
}

export default function SprintPlanningDetails({
    sprint,
    isLoaded,
    isFiltering,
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
    onEditSprint,
    onDeleteSprint,
}: SprintPlanningDetailsProps) {
    const totalCapacity = activeTeams.reduce(
        (total, team) => total + (team.capacity_points ?? 0),
        0
    );

    return (
        <>
            <IndividualSprintHeader
                sprint={sprint}
                isLoaded={isLoaded}
                plannedTickets={plannedTickets}
                totalCapacity={totalCapacity}
                canManageSprints={canManageSprints}
                canTogglePlanning={canTogglePlanning}
                canDeleteSprint={canDeleteSprint}
                planningLocked={planningLocked}
                onBack={onBack}
                onTogglePlanning={onTogglePlanning}
                onEditSprint={onEditSprint}
                onDeleteSprint={onDeleteSprint}
            />
            <div className={canViewTeamDetails
                ? styles.individualGrid
                : `${styles.individualGrid} ${styles.individualGridSingleColumn}`}>
                <SprintBacklog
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
                    isFiltering={isFiltering}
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
                />
                {canViewTeamDetails && (
                    <TeamDetails
                        teams={activeTeams}
                        plannedTickets={plannedTickets}
                        isLoaded={isLoaded}
                        planningLocked={planningLocked}
                    />
                )}
            </div>
        </>
    );
}

