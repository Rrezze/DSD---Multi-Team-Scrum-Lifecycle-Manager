import Button from "../../components/button/Button";
import Notification from "../../components/notification/notification";
import ViewTicket from "../../components/ticketDetails/viewTicket";
import EditTicket from "../../components/ticketEdit/editTicket";
import DeleteSprint from "./components/deleteSprint/deleteSprint";
import SprintPlanningDetails from "./components/sprintPlanningDetails/sprintPlanningDetails";
import SprintPlanningOverview from "./components/sprintPlanningOverview/sprintPlanningOverview";
import SprintForm from "./components/sprintForm/sprintForm";
import TeamAssignment from "./components/teamAssignment/teamAssignment";
import useSprintPlanning from "./useSprintPlanning";
import { toApiSprint } from "./sprintPlanningUtils";
import styles from "./sprintPlanning.module.css";
import LoadingSpinner from "../../components/loadingSpinner/loadingSpinner";

export default function SprintPlanning({
    initialSprintId = null,
    initialViewMode,
}: {
    initialSprintId?: number | null;
    initialViewMode?: "overview" | "planning";
}) {
    const planning = useSprintPlanning(initialSprintId, initialViewMode);
    const { data, view, actions, permissions } = planning;
    const sprint = data.sprint;
    const showOverview = view.viewMode === "overview"
        || (!sprint && !data.isSprintsLoading && permissions.canCreateSprint);
    // The list of sprints and the overview, or the tickets of the opened sprint.
    const isLoading = showOverview
        ? !data.isOverviewLoaded
        : sprint
            ? !data.isSprintPlanLoaded && !data.error
            : data.isSprintsLoading;

    const openTeamAssignment = (ticketId: number, teamIds: number[]) => {
        if (!permissions.canEditTicketTeams) return;
        view.setTeamModalTicketId(ticketId);
        view.setTeamModalSelection(teamIds);
        view.setTeamModalSearch("");
    };

    return (
        <main className={`${styles.page} ${isLoading ? "page-loading" : ""}`}>
            {isLoading && <LoadingSpinner page label="Loading sprint planning..." />}
            {data.notification && (
                <Notification
                    key={`${data.notification.type}-${data.notification.message}`}
                    type={data.notification.type}
                    message={data.notification.message}
                />
            )}
            {data.error && (
                <div className={styles.errorBanner} role="alert">
                    <span>{data.error}</span>
                    <Button type="button" variant="secondary" onClick={actions.retryLoad}>
                        Retry
                    </Button>
                </div>
            )}

            {showOverview ? (
                <SprintPlanningOverview
                    isLoaded={data.isOverviewLoaded}
                    tickets={data.overviewBacklogTickets}
                    availableEstimateValues={data.availableEstimateValues}
                    sprints={data.sprints}
                    allTeams={data.allTeams}
                    plannedBySprint={data.overviewPlannedBySprint}
                    canCreateSprint={permissions.canCreateSprint}
                    canPlanSprint={permissions.canPlanSprint}
                    canEditTeams={permissions.canEditTicketTeams}
                    savingTicketIds={data.savingTicketIds}
                    planningLockedBySprint={data.planningLockedBySprint}
                    capacityBySprint={data.overviewCapacityBySprint}
                    search={view.search}
                    onSearchChange={view.setSearch}
                    typeFilter={view.overviewTypeFilter}
                    statusFilter={view.overviewStatusFilter}
                    estimateFilter={view.overviewEstimateFilter}
                    priorityFilter={view.overviewPriorityFilter}
                    onOpenFilter={() => view.setOverviewFilterOpen(true)}
                    filterOpen={view.overviewFilterOpen}
                    onCloseFilter={() => view.setOverviewFilterOpen(false)}
                    onTypeFilterChange={view.setOverviewTypeFilter}
                    onStatusFilterChange={view.setOverviewStatusFilter}
                    onEstimateFilterChange={view.setOverviewEstimateFilter}
                    onPriorityFilterChange={view.setOverviewPriorityFilter}
                    onCreateSprint={actions.openCreateForm}
                    onSelectSprint={(sprintId) => {
                        data.setSelectedSprintId(sprintId);
                        view.setViewMode("planning");
                    }}
                    onViewTicket={actions.openViewTicket}
                    onAssignTeams={(ticket) => openTeamAssignment(ticket.id, ticket.teams)}
                    onRemoveTeamAssignment={actions.removeTeamAssignment}
                    onMoveTicket={actions.moveTicket}
                />
            ) : isLoading ? (
                <div className="page-title">
                    <h1>Sprint Planning</h1>
                </div>
            ) : sprint ? (
                <SprintPlanningDetails
                    sprint={sprint}
                    isLoaded={data.isSprintPlanLoaded}
                    plannedTickets={data.visiblePlannedTickets}
                    activeTeams={data.activeTeams}
                    availableTeams={data.availableTeams}
                    allTeams={data.allTeams}
                    canViewTeamDetails={permissions.canViewTeamDetails}
                    canManageSprints={permissions.canManageSprints}
                    canEditTeams={permissions.canEditTicketTeams}
                    savingTicketIds={data.savingTicketIds}
                    canTogglePlanning={permissions.canTogglePlanning}
                    canDeleteSprint={data.canDeleteSprint}
                    planningLocked={data.planningLocked}
                    backlogTickets={data.backlogTickets}
                    backlogTypeFilter={view.backlogTypeFilter}
                    onBacklogTypeFilterChange={view.setBacklogTypeFilter}
                    backlogTeamFilter={view.backlogTeamFilter}
                    onBacklogTeamFilterChange={view.setBacklogTeamFilter}
                    backlogEstimateFilter={view.backlogEstimateFilter}
                    onBacklogEstimateFilterChange={view.setBacklogEstimateFilter}
                    backlogPriorityFilter={view.backlogPriorityFilter}
                    onBacklogPriorityFilterChange={view.setBacklogPriorityFilter}
                    backlogStatusFilter={view.backlogStatusFilter}
                    backlogFilterOpen={view.backlogFilterOpen}
                    onCloseBacklogFilter={() => view.setBacklogFilterOpen(false)}
                    onBacklogStatusFilterChange={view.setBacklogStatusFilter}
                    onBack={() => {
                        data.setSelectedSprintId(null);
                        view.setViewMode("overview");
                    }}
                    onTogglePlanning={() => actions.togglePlanningLock(sprint.id)}
                    onOpenFilter={() => view.setBacklogFilterOpen(true)}
                    onViewTicket={actions.openViewTicket}
                    onOpenTeamAssignment={openTeamAssignment}
                    onRemoveTeamAssignment={actions.removeTeamAssignment}
                    onAssignTicketToTeam={actions.assignTicketToTeam}
                    developerTeamId={data.selectedDeveloperTeamId}
                    isDeveloper={permissions.isDeveloper}
                    onEditSprint={actions.openEditForm}
                    onDeleteSprint={actions.openDeleteDialog}
                />
            ) : (
                <p className={styles.emptyState}>
                    {permissions.canCreateSprint
                        ? "No sprints yet. Create a sprint to start planning."
                        : "No sprints are available to view yet."}
                </p>
            )}  

            <ViewTicket
                ticket={view.viewedTicket}
                teams={data.allTeams}
                sprints={data.sprints}
                canEdit={permissions.canEditTickets}
                showPriority
                onClose={() => view.setViewedTicket(null)}
                onEdit={(ticket) => {
                    //view.setViewedTicket(null);
                    void actions.openEditTicket(ticket);
                }}
            />
            {permissions.canEditTickets && (
                <EditTicket
                    // The parent can be missing in the list, e.g. when it's Done.
                    ticket={view.ticketToEdit && {
                        ...view.ticketToEdit,
                        parentTitle: view.ticketToEdit.parent_title,
                        parentType: view.ticketToEdit.parent_type,
                    }}
                    tickets={data.editingTickets}
                    showPriority
                    showSprint
                    sprints={data.sprints.map(toApiSprint)}
                    isLoadingSprints={data.isSprintsLoading}
                    getSprintMoveError={actions.getSprintMoveError}
                    showTeams={permissions.canEditTicketTeams}
                    estimateRequired={false}
                    onClose={() => view.setTicketToEdit(null)}
                    onSuccess={(updatedTicket) => {
                        actions.updateTicketState(updatedTicket);
                        data.setNotification({
                            type: "success",
                            message: "Ticket updated successfully.",
                        });
                    }}
                />
            )}

            <TeamAssignment
                isOpen={permissions.canEditTicketTeams && view.teamModalTicketId !== null}
                // In the overview only backlog tickets are assigned here, to any team.
                teams={showOverview ? data.allTeams : data.teams}
                selection={view.teamModalSelection}
                onSelectionChange={view.setTeamModalSelection}
                search={view.teamModalSearch}
                onSearchChange={view.setTeamModalSearch}
                onClose={() => view.setTeamModalTicketId(null)}
                onSave={actions.saveTeamAssignments}
            />
            {data.removalWarning}
            <DeleteSprint
                isOpen={view.isDeleteOpen && permissions.canManageSprints}
                sprint={data.sprint}
                plannedTicketCount={data.plannedTickets.length}
                isDeleting={data.isDeleting}
                error={data.deleteError}
                onClose={() => view.setIsDeleteOpen(false)}
                onDelete={() => void actions.handleDeleteSprint()}
            />

            {permissions.canManageSprints && (
                <SprintForm
                    key={view.editingSprint?.id ?? "create-sprint"}
                    isOpen={view.isFormOpen}
                    sprint={view.editingSprint}
                    sprints={data.sprints}
                    onClose={() => view.setIsFormOpen(false)}
                    onSubmit={actions.handleSubmitSprint}
                />
            )}
        </main>
    );
}
