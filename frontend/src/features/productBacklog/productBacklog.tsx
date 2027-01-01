import { useRef, useState } from "react";

import Notification from "../../components/notification/notification";
import useUnsavedChanges from "../../components/unsavedChanges/useUnsavedChanges";
import CreateTicket from "./components/createTicket/createTicket";
import DeleteTicket from "./components/deleteTicket/deleteTicket";
import ProductBacklogContent from "./components/productBacklogContent/productBacklogContent";
import ProductBacklogFilters from "./components/productBacklogFilters/productBacklogFilters";
import ProductBacklogHeader from "./components/productBacklogHeader/productBacklogHeader";
import TicketDrawer from "./components/ticketDrawer/ticketDrawer";
import styles from "./productBacklog.module.css";
import type { BacklogTicket } from "./productBacklogTypes";
import { belongsToView } from "./productBacklogUtils";
import useProductBacklog from "./useProductBacklog";

interface ProductBacklogProps {
    focusHeading?: boolean;
}

interface ProductBacklogViewProps extends ProductBacklogProps {
    archiveMode: boolean;
    initialTicket: BacklogTicket | null;
    // With the ticket to keep open, if any
    onToggleArchive: (openTicket: BacklogTicket | null) => void;
}

function ProductBacklogView({
    focusHeading = false,
    archiveMode,
    initialTicket,
    onToggleArchive,
}: ProductBacklogViewProps) {
    const backlog = useProductBacklog({ archiveMode, initialTicket });
    // Everything that closes the edit form goes through leave
    const { leave, setFormStatus, discardWarning } = useUnsavedChanges();
    const heading = useRef<HTMLHeadingElement>(null);

    // The drawer stays open only if its ticket is in the other page
    const toggleArchive = () => {
        const ticket = backlog.ticketDetail;
        onToggleArchive(ticket && belongsToView(ticket, !archiveMode) ? ticket : null);
    };

    return (
        <div className={styles.layout}>
            <main className={`${styles.page} ${backlog.isFirstLoad ? "page-loading" : ""}`}>
                <ProductBacklogHeader
                    headingRef={heading}
                    focusHeading={focusHeading}
                    archiveMode={archiveMode}
                    onToggleArchive={() => leave(toggleArchive)}
                    isRefreshing={backlog.isRefreshing}
                    onRefresh={() => void backlog.refreshNow()}
                    onCreateTicket={backlog.openCreateTicket}
                />

                <Notification
                    type="success"
                    message={backlog.successMessage}
                />
                <Notification
                    type="error"
                    message={backlog.refreshError}
                />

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
                    onReordered={backlog.showReorderedTickets}
                    selectedTicketId={backlog.selectedTicket?.id}
                    onTicketClick={(ticket) =>
                        leave(() => void backlog.openTicketDetails(ticket))
                    }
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
            </main>

            {backlog.selectedTicket && (
                <TicketDrawer
                    ticket={backlog.selectedTicket}
                    detail={backlog.ticketDetail}
                    teams={backlog.teams}
                    sprints={backlog.sprints}
                    mode={backlog.detailMode}
                    archiveMode={archiveMode}
                    edit={{
                        tickets: backlog.allTickets,
                        isLoadingSprints: backlog.isLoadingSprints,
                        sprintsError: backlog.sprintFetchError,
                        onSave: backlog.saveTicketEdit,
                        onCancel: () => leave(backlog.closeTicketEdit),
                        onStatusChange: setFormStatus,
                    }}
                    error={backlog.ticketDetailsError}
                    closeOnEscape={
                        !backlog.ticketToDelete && !backlog.isCreateTicketModalOpen
                    }
                    onClose={() => leave(backlog.closeTicketDetails)}
                    onEdit={
                        backlog.canEditTickets
                            ? (ticket) => void backlog.openTicketEdit(ticket)
                            : undefined
                    }
                    onDelete={
                        backlog.canDeleteTickets
                            ? backlog.openDeleteTicket
                            : undefined
                    }
                />
            )}
            {discardWarning}
        </div>
    );
}

export default function ProductBacklog({
    focusHeading = false,
}: ProductBacklogProps) {
    const [archiveMode, setArchiveMode] = useState(false);
    const [openTicket, setOpenTicket] = useState<BacklogTicket | null>(null);

    return (
        <ProductBacklogView
            key={archiveMode ? "archive" : "backlog"}
            focusHeading={focusHeading && !archiveMode}
            archiveMode={archiveMode}
            initialTicket={openTicket}
            onToggleArchive={(ticket) => {
                setOpenTicket(ticket);
                setArchiveMode((currentMode) => !currentMode);
            }}
        />
    );
}
