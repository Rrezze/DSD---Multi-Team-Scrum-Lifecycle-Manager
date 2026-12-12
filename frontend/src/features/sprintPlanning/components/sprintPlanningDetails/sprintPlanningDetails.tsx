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
    canViewTeamDetails: boolean;
    canManageSprints: boolean;
    canEditTeams: boolean;
    canTogglePlanning: boolean;
    canDeleteSprint: boolean;
    planningLocked: boolean;
    backlogStatusFilter: string[];
    backlogFilterOpen: boolean;
    onCloseBacklogFilter: () => void;
    onBacklogStatusFilterChange: (value: string[]) => void;
    onBack: () => void;
    onTogglePlanning: () => void;
    onOpenFilter: () => void;
    onViewTicket: (ticket: BacklogTicket) => void;
    onOpenTeamAssignment: (ticketId: number, teamIds: number[]) => void;
    onRemoveTeamAssignment: (ticketId: number, teamId: number, teamIds: number[]) => void;
    onEditSprint: () => void;
    onDeleteSprint: () => void;
}

export default function SprintPlanningDetails({
    sprint,
    isLoaded,
    plannedTickets,
    activeTeams,
    availableTeams,
    canViewTeamDetails,
    canManageSprints,
    canEditTeams,
    canTogglePlanning,
    canDeleteSprint,
    planningLocked,
    backlogStatusFilter,
    backlogFilterOpen,
    onCloseBacklogFilter,
    onBacklogStatusFilterChange,
    onBack,
    onTogglePlanning,
    onOpenFilter,
    onViewTicket,
    onOpenTeamAssignment,
    onRemoveTeamAssignment,
    onEditSprint,
    onDeleteSprint,
}: SprintPlanningDetailsProps) {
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
            <div className={canViewTeamDetails
                ? styles.individualGrid
                : `${styles.individualGrid} ${styles.individualGridSingleColumn}`}>
                <SprintBacklog
                    plannedTickets={plannedTickets}
                    isLoaded={isLoaded}
                    availableTeams={availableTeams}
                    canEditTeams={canEditTeams}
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
                    <TeamDetails teams={activeTeams} plannedTickets={plannedTickets} isLoaded={isLoaded} />
                )}
            </div>
        </>
    );
}

