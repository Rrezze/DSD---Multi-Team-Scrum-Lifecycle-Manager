import type { PlannedTicket, PlanningTeam, SprintDraft } from "../../sprintPlanningTypes";
import IndividualSprintHeader from "./sprintPlanningHeader";
import SprintBacklog from "./sprintBacklog";
import TeamDetails from "./teamDetails";
import styles from "./sprintPlanningDetails.module.css";

interface SprintPlanningDetailsProps {
    sprint: SprintDraft;
    plannedTickets: PlannedTicket[];
    activeTeams: PlanningTeam[];
    availableTeams: PlanningTeam[];
    canPlanSprint: boolean;
    canDeleteSprint: boolean;
    planningLocked: boolean;
    backlogStatusFilter: string;
    onBack: () => void;
    onTogglePlanning: () => void;
    onOpenFilter: () => void;
    onOpenTeamAssignment: (ticketId: number, teamIds: number[]) => void;
    onRemoveTeamAssignment: (ticketId: number, teamId: number, teamIds: number[]) => void;
    onEditSprint: () => void;
    onDeleteSprint: () => void;
}

export default function SprintPlanningDetails({
    sprint,
    plannedTickets,
    activeTeams,
    availableTeams,
    canPlanSprint,
    canDeleteSprint,
    planningLocked,
    backlogStatusFilter,
    onBack,
    onTogglePlanning,
    onOpenFilter,
    onOpenTeamAssignment,
    onRemoveTeamAssignment,
    onEditSprint,
    onDeleteSprint,
}: SprintPlanningDetailsProps) {
    return (
        <>
            <IndividualSprintHeader
                sprint={sprint}
                plannedTickets={plannedTickets}
                canPlanSprint={canPlanSprint}
                canDeleteSprint={canDeleteSprint}
                planningLocked={planningLocked}
                onBack={onBack}
                onTogglePlanning={onTogglePlanning}
                onEditSprint={onEditSprint}
                onDeleteSprint={onDeleteSprint}
            />
            <div className={styles.individualGrid}>
                <SprintBacklog
                    plannedTickets={plannedTickets}
                    availableTeams={availableTeams}
                    canPlanSprint={canPlanSprint}
                    planningLocked={planningLocked}
                    statusFilter={backlogStatusFilter}
                    onOpenFilter={onOpenFilter}
                    onOpenTeamAssignment={onOpenTeamAssignment}
                    onRemoveTeamAssignment={onRemoveTeamAssignment}
                />
                <TeamDetails teams={activeTeams} plannedTickets={plannedTickets} />
            </div>
        </>
    );
}

