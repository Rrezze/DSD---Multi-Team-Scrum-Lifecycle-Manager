import { useRef, useState } from "react";

import Notification from "../../components/notification/notification";
import CreateTicket from "./components/createTicket/createTicket";
import DeleteTicket from "./components/deleteTicket/deleteTicket";
import EditTicket from "./components/editTicket/editTicket";
import ProductBacklogContent from "./components/productBacklogContent/productBacklogContent";
import ProductBacklogFilters from "./components/productBacklogFilters/productBacklogFilters";
import ProductBacklogHeader from "./components/productBacklogHeader/productBacklogHeader";
import TicketDetails from "./components/ticketDetails/ticketDetails";
import styles from "./productBacklog.module.css";
import useProductBacklog from "./useProductBacklog";

interface ProductBacklogProps {
    focusHeading?: boolean;
}

interface ProductBacklogViewProps extends ProductBacklogProps {
    archiveMode: boolean;
    onToggleArchive: () => void;
}

function ProductBacklogView({
    focusHeading = false,
    archiveMode,
    onToggleArchive,
}: ProductBacklogViewProps) {
    const backlog = useProductBacklog({ archiveMode });
    const heading = useRef<HTMLHeadingElement>(null);
    // The error is then the only thing under the title.
    const hasLoadFailed = backlog.ticketFetchError !== "";


    return (
        <main className={`${styles.page} ${backlog.isFirstLoad ? "page-loading" : ""} ${hasLoadFailed ? "page-failed" : ""}`}>
            <ProductBacklogHeader
                headingRef={heading}
                focusHeading={focusHeading}
                archiveMode={archiveMode}
                onToggleArchive={onToggleArchive}
                onCreateTicket={backlog.openCreateTicket}
            />

            <Notification
                type="success"
                message={backlog.successMessage}
            />

            {!hasLoadFailed && (
                <ProductBacklogFilters
                    archiveMode={archiveMode}
                    searchTerm={backlog.searchTerm}
                    selectedType={backlog.selectedType}
                    selectedStatus={backlog.selectedStatus}
                    selectedPriorityLevel={backlog.selectedPriorityLevel}
                    selectedTeam={backlog.selectedTeam}
                    teams={backlog.teams}
                    isLoadingTeams={backlog.isLoadingTeams}
                    teamFetchError={backlog.teamFetchError}
                    onSearchTermChange={backlog.setSearchTerm}
                    onTypeChange={backlog.setSelectedType}
                    onStatusChange={backlog.setSelectedStatus}
                    onPriorityLevelChange={backlog.setSelectedPriorityLevel}
                    onTeamChange={backlog.setSelectedTeam}
                />
            )}


            <ProductBacklogContent
                tickets={backlog.tickets}
                allTickets={backlog.allTickets}
                teams={backlog.teams}
                archiveMode={archiveMode}
                canReorder={!archiveMode && backlog.canReorder}
                isLoadingTickets={backlog.isLoadingTickets || backlog.isFirstLoad}
                isFirstLoad={backlog.isFirstLoad}
                ticketFetchError={backlog.ticketFetchError}
                allTicketsFetchError={backlog.allTicketsFetchError}
                teamFetchError={backlog.teamFetchError}
                onRetryTickets={backlog.retryTickets}
                onTicketClick={(ticket) => void backlog.openTicketDetails(ticket)}
                onDelete={
                    backlog.canDeleteTickets
                        ? backlog.openDeleteTicket
                        : undefined
                }
            />

            <DeleteTicket
                isOpen={backlog.canDeleteTickets && backlog.ticketToDelete !== null}
                ticket={backlog.ticketToDelete}
                isDeleting={backlog.isDeletingTicket}
                error={backlog.deleteTicketError}
                onClose={backlog.closeDeleteTicket}
                onDelete={() => {
                    void backlog.handleDeleteTicket(() => {
                        heading.current?.focus();
                    });
                }}
            />

            <CreateTicket
                isOpen={backlog.isCreateTicketModalOpen}
                onClose={backlog.closeCreateTicket}
                onSuccess={backlog.handleTicketCreated}
                tickets={backlog.allTickets}
            />

            {backlog.detailMode === "view" && (
                <TicketDetails
                    ticket={backlog.selectedTicket}
                    teams={backlog.teams}
                    sprints={backlog.sprints}
                    canEdit={backlog.canEditTickets}
                    isLoading={backlog.showTicketDetailsLoading}
                    error={backlog.ticketDetailsError}
                    onClose={backlog.closeTicketDetails}
                    onEdit={(ticket) => void backlog.openTicketEdit(ticket)}
                />
            )}

            {backlog.detailMode === "edit" && (
                <EditTicket
                    ticket={backlog.ticketToEdit}
                    tickets={backlog.allTickets}
                    sprints={backlog.sprints}
                    isLoadingSprints={backlog.isLoadingSprints}
                    sprintsError={backlog.sprintFetchError}
                    isLoading={backlog.showTicketDetailsLoading}
                    error={backlog.ticketDetailsError}
                    onClose={backlog.closeTicketDetails}
                    onSuccess={backlog.handleTicketUpdated}
                />
            )}
        </main>
    );
}

export default function ProductBacklog({
    focusHeading = false,
}: ProductBacklogProps) {
    const [archiveMode, setArchiveMode] = useState(false);

    return (
        <ProductBacklogView
            key={archiveMode ? "archive" : "backlog"}
            focusHeading={focusHeading && !archiveMode}
            archiveMode={archiveMode}
            onToggleArchive={() =>
                setArchiveMode((currentMode) => !currentMode)
            }
        />
    );
}
