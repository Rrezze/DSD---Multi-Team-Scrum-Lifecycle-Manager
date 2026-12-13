
/**
 * Product Backlog Page
 *
 * Responsible for displaying the Product Backlog page
 * and managing ticket-related actions.
 *
 * Architecture:
 * - Shared Button provides reusable button styling.
 * - Shared Notification displays success and error messages.
 * - productBacklogApi handles backend communication.
 * - productBacklogTypes provides feature-specific TypeScript types.
 *
 * Search and filter controls are arranged in a single toolbar.
 * Ticket forms and their validation remain within their own components.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import styles from "./productBacklog.module.css";

import Button from "../../components/button/Button";
import Notification from "../../components/notification/notification";

import DeleteTicket from "./components/deleteTicket/deleteTicket";
import CreateTicket from "./components/createTicket/createTicket";
import EditTicket from "../../components/ticketEdit/editTicket";
import ViewTicket from "../../components/ticketDetails/viewTicket";
import ProductBacklogTable from "./components/productBacklogTable/productBacklogTable";
import useDelayedFlag from "../../hooks/useDelayedFlag";

import { getBacklogTickets } from "./productBacklogApi";
import { getTeams } from "../teams/teamsApi";
import type { BacklogTicket, PriorityLevel } from "./productBacklogTypes";
import type { ApiTeam } from "../teams/teamsTypes";

import { useAuth } from "../authentication/authContext";
import { CloseIcon, SearchIcon } from "../../components/icons/Icons";

interface ProductBacklogProps {
    focusHeading?: boolean;
}

export default function ProductBacklog({ focusHeading = false }: ProductBacklogProps) {
    const { permissions, user } = useAuth();
    const canEditTickets = user?.role === "PRODUCT_OWNER";
    const heading = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        document.title = "Product Backlog | Multi-Team Scrum";
        if (focusHeading) heading.current?.focus();
    }, [focusHeading]);

    const [tickets, setTickets] = useState<BacklogTicket[]>([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedType, setSelectedType] = useState("");
    const [selectedStatus, setSelectedStatus] = useState("");
    const [selectedPriorityLevel, setSelectedPriorityLevel] =
        useState<PriorityLevel | "">("");
    const [teams, setTeams] = useState<ApiTeam[]>([]);
    const [selectedTeam, setSelectedTeam] = useState("");
    const [isLoadingTeams, setIsLoadingTeams] = useState(true);
    const [teamFetchError, setTeamFetchError] = useState("");
    const [isLoadingTickets, setIsLoadingTickets] = useState(true);
    const showTicketsLoading = useDelayedFlag(isLoadingTickets);
    const [ticketFetchError, setTicketFetchError] = useState("");
    const [allTickets, setAllTickets] = useState<BacklogTicket[]>([]);
    const [selectedTicket, setSelectedTicket] =
        useState<BacklogTicket | null>(null);

    const [ticketToDelete, setTicketToDelete] =
        useState<BacklogTicket | null>(null);

    const [ticketToEdit, setTicketToEdit] =
        useState<BacklogTicket | null>(null);

    const [isCreateTicketModalOpen, setIsCreateTicketModalOpen] =
        useState(false);

    const [successMessage, setSuccessMessage] = useState("");

    // Fetch tickets using the currently selected search and filter values.
    const fetchTickets = useCallback(async () => {
        try {
            setIsLoadingTickets(true);
            setTicketFetchError("");

            const data = await getBacklogTickets({
                search: searchTerm,
                type: selectedType,
                status: selectedStatus,
                priority_level: selectedPriorityLevel || undefined,
                team: selectedTeam,
                includeSprintTickets: true,
            });

            setTickets(data);
        } catch (error) {
            setTicketFetchError(
                error instanceof Error
                    ? error.message
                    : "Failed to load backlog tickets."
            );
        } finally {
            setIsLoadingTickets(false);
        }
    }, [searchTerm, selectedType, selectedStatus, selectedPriorityLevel, selectedTeam]);

    // Fetch all tickets for looking up parent ticket titles.
    const fetchAllTickets = useCallback(async () => {
        try {
            const data = await getBacklogTickets({ includeSprintTickets: true });
            setAllTickets(data);
        } catch (error) {
            console.error("Failed to load parent ticket information:", error);
        }
    }, []);

    useEffect(() => {
        void fetchAllTickets();
    }, [fetchAllTickets]);

    // Reload tickets whenever the search or filter values change.
    useEffect(() => {
        void fetchTickets();
    }, [fetchTickets]);

    // Open Create Ticket modal.
    const handleCreateTicketModalOpen = () => {
        setSuccessMessage("");
        setIsCreateTicketModalOpen(true);
    };

    // Handle successful ticket creation.
    const handleTicketCreated = () => {
        setIsCreateTicketModalOpen(false);
        setSuccessMessage("Ticket created successfully!");
        void fetchTickets();
        void fetchAllTickets();

    };

    // Open ticket details.
    const handleTicketClick = (ticket: BacklogTicket) => {
        setSelectedTicket(ticket);
    };

    const handleDeleteTicket = (ticket: BacklogTicket) => {
        setSuccessMessage("");
        setTicketToDelete(ticket);
    };

    const handleTicketDeleted = () => {
        heading.current?.focus();
        setTicketToDelete(null);
        setSuccessMessage("Ticket deleted successfully!");
        void fetchTickets();
        void fetchAllTickets();
    };

    // Open Edit Ticket modal.
    const handleEditTicket = (ticket: BacklogTicket) => {
        setTicketToEdit(ticket);
        setSelectedTicket(null);
        setSuccessMessage("");
    };

    // Handle successful ticket update.
    const handleTicketUpdated = () => {
        setSuccessMessage("Ticket updated successfully!");
        void fetchTickets();
        void fetchAllTickets();
    };

    // Fetch available teams for the Teams filter.
    useEffect(() => {
        let isMounted = true;

        const fetchTeams = async () => {
            try {
                setIsLoadingTeams(true);
                setTeamFetchError("");

                const data = await getTeams({ includeInactive: true });

                if (isMounted) {
                    setTeams(data);
                }
            } catch (error) {
                if (isMounted) {
                    setTeamFetchError(
                        error instanceof Error
                            ? error.message
                            : "Failed to load teams."
                    );
                }
            } finally {
                if (isMounted) {
                    setIsLoadingTeams(false);
                }
            }
        };

        void fetchTeams();

        return () => {
            isMounted = false;
        };
    }, []);
    return (
        <main className={styles.page}>
            {/* Page Header */}
            <div className={styles.pageHeader}>
                <div className="page-title">
                    <h1 ref={heading} tabIndex={-1}>
                        Product Backlog
                    </h1>

                    <p className="page-description">
                        Manage and organize your product backlog tickets.
                    </p>
                </div>

                <Button type="button" onClick={handleCreateTicketModalOpen}>
                    + Create Ticket
                </Button>
            </div>

            {/* Success Notification */}
            <Notification
                type="success"
                message={successMessage}
            />

            {/* Search and Filter Toolbar */}
            <div className={styles.toolbarContainer}>

                {/* Search Tickets */}
                <div className={styles.searchContainer}>
                    <span
                        className={styles.searchIcon}
                        aria-hidden="true"
                    >
                        <SearchIcon size={16} />
                    </span>

                    <input
                        type="text"
                        className={styles.searchInput}
                        placeholder="Search tickets by title or description..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        aria-label="Search tickets by title or description"
                    />

                    {searchTerm && (
                        <button
                            type="button"
                            className={styles.clearSearchButton}
                            onClick={() => setSearchTerm("")}
                            aria-label="Clear search"
                        >
                            <CloseIcon size={16} />
                        </button>
                    )}
                </div>

                {/* Ticket Filters */}
                <div className={styles.filterContainer}>

                    {/* Filter by Ticket Type */}
                    <div className={styles.filterGroup}>
                        <label htmlFor="ticket-type-filter">
                            Ticket Type
                        </label>

                        <select
                            id="ticket-type-filter"
                            value={selectedType}
                            onChange={(e) => setSelectedType(e.target.value)}
                        >
                            <option value="">All Types</option>
                            <option value="EPIC">Epic</option>
                            <option value="STORY">Story</option>
                            <option value="TASK">Task</option>
                            <option value="BUG">Bug</option>
                        </select>
                    </div>

                    {/* Filter by Ticket Status */}
                    <div className={styles.filterGroup}>
                        <label htmlFor="ticket-status-filter">
                            Status
                        </label>

                        <select
                            id="ticket-status-filter"
                            value={selectedStatus}
                            onChange={(e) => setSelectedStatus(e.target.value)}
                        >
                            <option value="">All Statuses</option>
                            <option value="TODO">To Do</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="WAITING_FOR_QA">Waiting for QA</option>
                            <option value="IN_QA">In QA</option>
                            <option value="DONE">Done</option>
                        </select>
                    </div>
                    {/* Filter by Priority */}
                    <div className={styles.filterGroup}>
                        <label htmlFor="ticket-priority-level-filter">
                            Priority
                        </label>

                        <select
                            id="ticket-priority-level-filter"
                            value={selectedPriorityLevel}
                            onChange={(e) =>
                                setSelectedPriorityLevel(
                                    e.target.value as PriorityLevel | ""
                                )
                            }
                        >
                            <option value="">All</option>
                            <option value="HIGH">High</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="LOW">Low</option>
                        </select>
                    </div>
                    {/* Filter by Team */}
                    <div className={styles.filterGroup}>
                        <label htmlFor="ticket-team-filter">
                            Team
                        </label>
                        <select
                            id="ticket-team-filter"
                            value={selectedTeam}
                            onChange={(e) => setSelectedTeam(e.target.value)}
                            disabled={isLoadingTeams || Boolean(teamFetchError)}
                        >
                            <option value="">All Teams</option>
                            <option value="none">Unassigned</option>

                            {teams.filter((team) => team.is_active).map((team) => (
                                <option key={team.id} value={String(team.id)}>
                                    {team.name}
                                </option>
                            ))}
                        </select>

                    </div>
                </div>
            </div>

            {(teamFetchError || ticketFetchError) && (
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
                                onClick={() => void fetchTickets()}
                            >
                                Retry
                            </Button>
                        </div>
                    )}
                </div>
            )}

            {/* Product Backlog Table */}
            {isLoadingTickets ? (
                showTicketsLoading ? <p>Loading backlog tickets...</p> : null
            ) : !ticketFetchError ? (
                <ProductBacklogTable
                    canReorder={permissions.canReorderTickets}
                    tickets={tickets}
                    parentTickets={allTickets}
                    teams={teams}
                    onTicketClick={handleTicketClick}
                    onDelete={permissions.canDeleteTickets ? handleDeleteTicket : undefined}
                />
            ) : null}

            {permissions.canDeleteTickets && ticketToDelete && (
                <DeleteTicket
                    ticket={ticketToDelete}
                    onClose={() => setTicketToDelete(null)}
                    onSuccess={handleTicketDeleted}
                />
            )}

            {/* Create Ticket */}
            <CreateTicket
                isOpen={isCreateTicketModalOpen}
                onClose={() => setIsCreateTicketModalOpen(false)}
                onSuccess={handleTicketCreated}
                tickets={allTickets}
            />

            {/* View Ticket */}
            <ViewTicket
                ticket={selectedTicket}
                teams={teams}
                canEdit={canEditTickets}
                showPriority
                onClose={() => setSelectedTicket(null)}
                onEdit={handleEditTicket}
            />

            {/* Edit Ticket */}
            {canEditTickets && (
                <EditTicket
                    ticket={ticketToEdit}
                    tickets={allTickets}
                    showPriority
                    onClose={() => setTicketToEdit(null)}
                    onSuccess={handleTicketUpdated}
                />
            )}
        </main>
    );
}
