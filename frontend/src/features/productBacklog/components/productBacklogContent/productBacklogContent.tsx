import type { ApiTeam } from "../../../teams/teamsTypes";
import type { BacklogTicket } from "../../productBacklogTypes";
import styles from "../../productBacklog.module.css";
import ProductBacklogTable from "../productBacklogTable/productBacklogTable";
import LoadingSpinner from "../../../../components/loadingSpinner/loadingSpinner";
import ServerError from "../../../../components/serverError/serverError";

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
    onRetryTickets: () => void;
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
    onRetryTickets,
    onDelete,
    onTicketClick,
}: ProductBacklogContentProps) {
    /**
     * 1. create an array with the three possible errors, if an error is not active -> null
     * 2. Filter the array to keep only the non null elements
     * When the server is down everything fails with the same message, so it's shown once.
     */
    const ticketError = ticketFetchError || allTicketsFetchError;
    const fetchErrors = [
        teamFetchError && teamFetchError !== ticketError
            ? { id: "teams", message: teamFetchError, canRetry: !ticketError }
            : null,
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
                parentTickets={allTickets}
                teams={teams}
                emptyMessage={
                    archiveMode
                        ? "No completed tickets found in the archive."
                        : undefined
                }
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
                        <ServerError
                            key={error.id}
                            message={error.message}
                            onRetry={error.canRetry ? onRetryTickets : undefined}
                        />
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
