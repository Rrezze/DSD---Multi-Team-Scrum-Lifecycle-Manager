import Button from "../../../../components/button/Button";
import type { ApiTeam } from "../../../teams/teamsTypes";
import type { BacklogTicket } from "../../productBacklogTypes";
import styles from "../../productBacklog.module.css";
import ProductBacklogTable from "../productBacklogTable/productBacklogTable";
import LoadingSpinner from "../../../../components/loadingSpinner/loadingSpinner";

interface ProductBacklogContentProps {
    tickets: BacklogTicket[];
    allTickets: BacklogTicket[];
    teams: ApiTeam[];
    archiveMode: boolean;
    canReorder: boolean;
    isLoadingTickets: boolean;
    isFirstLoad: boolean;
    ticketFetchError: string;
    allTicketsFetchError: string;
    teamFetchError: string;
    selectedTicketId?: number;
    onRetryTickets: () => void;
    onReordered: (tickets: BacklogTicket[]) => void;
    onDelete?: (ticket: BacklogTicket) => void;
    onTicketClick: (ticket: BacklogTicket) => void;
}

export default function ProductBacklogContent({
    tickets,
    allTickets,
    teams,
    archiveMode,
    canReorder,
    isLoadingTickets,
    isFirstLoad,
    ticketFetchError,
    allTicketsFetchError,
    teamFetchError,
    selectedTicketId,
    onRetryTickets,
    onReordered,
    onDelete,
    onTicketClick,
}: ProductBacklogContentProps) {
    /**
     * 1. create an array with the three possible errors, if an error is not active -> null
     * 2. Filter the array to keep only the non null elements
     */
    const fetchErrors = [
        teamFetchError ? { id: "teams", message: teamFetchError, canRetry: false } : null,
        ticketFetchError ? { id: "tickets", message: ticketFetchError, canRetry: true } : null,
        allTicketsFetchError && !ticketFetchError // Show only if ticket correctly fetched, but allTickets is not.
            ? { id: "all-tickets", message: allTicketsFetchError, canRetry: true }
            : null,
    ].filter(
        (error): error is { id: string; message: string; canRetry: boolean } =>
            error !== null
    );

    const renderContent = () => {
        // While filtering, the old table stays until the new tickets arrive.
        if (isFirstLoad || ticketFetchError) {
            return null;
        }

        return (
            <ProductBacklogTable
                canReorder={canReorder}
                tickets={tickets}
                onReordered={onReordered}
                parentTickets={allTickets}
                teams={teams}
                emptyMessage={
                    archiveMode
                        ? "No completed tickets found in the archive."
                        : undefined
                }
                selectedTicketId={selectedTicketId}
                onDelete={onDelete}
                onTicketClick={onTicketClick}
            />
        );
    };

    return (
        <>
            {fetchErrors.length > 0 && (
                <div className={styles.errorMessages}>
                    {fetchErrors.map((error) => (
                        <div key={error.id} className={styles.fetchError} role="alert">
                            <p>{error.message}</p>
                            {error.canRetry && (
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={onRetryTickets}
                                >
                                    Retry
                                </Button>
                            )}
                        </div>
                    ))}
                </div>
            )}
            {isLoadingTickets && (
                <LoadingSpinner
                    page
                    quick={!isFirstLoad}
                    label={
                        archiveMode
                            ? "Loading archived tickets..."
                            : "Loading backlog tickets..."
                    }
                />
            )}
            {renderContent()}
        </>
    );
}
