import { useRef } from "react";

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

export default function ProductBacklog({
    focusHeading = false,
}: ProductBacklogProps) {
    const backlog = useProductBacklog();
    const heading = useRef<HTMLHeadingElement>(null);


    return (
        <main className={styles.page}>
            <ProductBacklogHeader
                headingRef={heading}
                focusHeading={focusHeading}
                onCreateTicket={backlog.openCreateTicket}
            />

            <Notification
                type="success"
                message={backlog.successMessage}
            />

            <ProductBacklogFilters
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

            <ProductBacklogContent
                tickets={backlog.tickets}
                allTickets={backlog.allTickets}
                teams={backlog.teams}
                canReorder={backlog.canReorder}
                isLoadingTickets={backlog.isLoadingTickets}
                showTicketsLoading={backlog.showTicketsLoading}
                ticketFetchError={backlog.ticketFetchError}
                allTicketsFetchError={backlog.allTicketsFetchError}
                teamFetchError={backlog.teamFetchError}
                onRetryTickets={backlog.retryTickets}
                onTicketClick={(ticket) => void backlog.openTicketDetails(ticket)}
                onDelete={backlog.canDeleteTickets ? backlog.openDeleteTicket : undefined}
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
                    isLoading={backlog.showTicketDetailsLoading}
                    error={backlog.ticketDetailsError}
                    onClose={backlog.closeTicketDetails}
                    onSuccess={backlog.handleTicketUpdated}
                />
            )}
        </main>
    );
}
