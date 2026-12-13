import Button from "../../../../components/button/Button";
import type { ApiTeam } from "../../../teams/teamsTypes";
import type { BacklogTicket } from "../../productBacklogTypes";
import styles from "../../productBacklog.module.css";
import ProductBacklogTable from "../productBacklogTable/productBacklogTable";

interface ProductBacklogContentProps {
    tickets: BacklogTicket[];
    allTickets: BacklogTicket[];
    teams: ApiTeam[];
    canReorder: boolean;
    isLoadingTickets: boolean;
    showTicketsLoading: boolean;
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
    canReorder,
    isLoadingTickets,
    showTicketsLoading,
    ticketFetchError,
    allTicketsFetchError,
    teamFetchError,
    onRetryTickets,
    onDelete,
    onTicketClick,
}: ProductBacklogContentProps) {
    return (
        <>
            {(teamFetchError || ticketFetchError || allTicketsFetchError) && (
                <div className={styles.errorMessages}>
                    {teamFetchError && (
                        <div className={styles.fetchError} role="alert">
                            <p>{teamFetchError}</p>
                        </div>
                    )}
                    {ticketFetchError && (
                        <div className={styles.fetchError} role="alert">
                            <p>{ticketFetchError}</p>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={onRetryTickets}
                            >
                                Retry
                            </Button>
                        </div>
                    )}
                    {allTicketsFetchError && !ticketFetchError && (
                        <div className={styles.fetchError} role="alert">
                            <p>{allTicketsFetchError}</p>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={onRetryTickets}
                            >
                                Retry
                            </Button>
                        </div>
                    )}
                </div>
            )}

            {isLoadingTickets ? (
                showTicketsLoading ? <p>Loading backlog tickets...</p> : null
            ) : !ticketFetchError ? (
                <ProductBacklogTable
                    canReorder={canReorder}
                    tickets={tickets}
                    parentTickets={allTickets}
                    teams={teams}
                    onDelete={onDelete}
                    onTicketClick={onTicketClick}
                />
            ) : null}
        </>
    );
}
