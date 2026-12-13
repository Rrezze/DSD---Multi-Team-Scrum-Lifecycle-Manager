import { useCallback, useEffect, useRef, useState } from "react";

import useDelayedFlag from "../../hooks/useDelayedFlag";
import { useAuth } from "../authentication/authContext";
import { getTeams } from "../teams/teamsApi";
import type { ApiTeam } from "../teams/teamsTypes";
import {
    getBacklogTickets,
    getTicketDetail,
} from "./productBacklogApi";
import type {
    BacklogTicket,
    TicketDetailMode,
} from "./productBacklogTypes";

export default function useProductBacklog() {
    const { permissions, user } = useAuth();
    const canEditTickets = user?.role === "PRODUCT_OWNER";

    const [tickets, setTickets] = useState<BacklogTicket[]>([]);
    const [allTickets, setAllTickets] = useState<BacklogTicket[]>([]);
    const [allTicketsFetchError, setAllTicketsFetchError] = useState("");
    const [teams, setTeams] = useState<ApiTeam[]>([]);

    const [searchTerm, setSearchTerm] = useState("");
    const [selectedType, setSelectedType] = useState<string[]>([]);
    const [selectedStatus, setSelectedStatus] = useState<string[]>([]);
    const [selectedPriorityLevel, setSelectedPriorityLevel] =
        useState<string[]>([]);
    const [selectedTeam, setSelectedTeam] = useState<string[]>([]);

    const [isLoadingTickets, setIsLoadingTickets] = useState(true);
    const showTicketsLoading = useDelayedFlag(isLoadingTickets);
    const [ticketFetchError, setTicketFetchError] = useState("");
    const ticketRequest = useRef(0);
    const allTicketsRequest = useRef(0);

    const [isLoadingTeams, setIsLoadingTeams] = useState(true);
    const [teamFetchError, setTeamFetchError] = useState("");

    const [detailMode, setDetailMode] =
        useState<TicketDetailMode>(null);
    const [selectedTicket, setSelectedTicket] =
        useState<BacklogTicket | null>(null);
    const [ticketToDelete, setTicketToDelete] =
        useState<BacklogTicket | null>(null);
    const [ticketToEdit, setTicketToEdit] =
        useState<BacklogTicket | null>(null);
    const [isLoadingTicketDetails, setIsLoadingTicketDetails] =
        useState(false);
    const [ticketDetailsError, setTicketDetailsError] = useState("");
    const detailRequest = useRef(0);

    const [isCreateTicketModalOpen, setIsCreateTicketModalOpen] =
        useState(false);
    const [successMessage, setSuccessMessage] = useState("");

    const fetchTickets = useCallback(async () => {
        const requestId = ticketRequest.current + 1;
        ticketRequest.current = requestId;

        try {
            setIsLoadingTickets(true);
            setTicketFetchError("");

            const data = await getBacklogTickets({
                search: searchTerm,
                type: selectedType.join(",") || undefined,
                status: selectedStatus.join(",") || undefined,
                priority_level: selectedPriorityLevel.join(",") || undefined,
                team: selectedTeam.join(",") || undefined,
                includeSprintTickets: true,
            });

            if (ticketRequest.current === requestId) {
                setTickets(data);
            }
        } catch (error) {
            if (ticketRequest.current === requestId) {
                setTicketFetchError(
                    error instanceof Error
                        ? error.message
                        : "Failed to load backlog tickets."
                );
            }
        } finally {
            if (ticketRequest.current === requestId) {
                setIsLoadingTickets(false);
            }
        }
    }, [
        searchTerm,
        selectedType,
        selectedStatus,
        selectedPriorityLevel,
        selectedTeam,
    ]);

    const fetchAllTickets = useCallback(async () => {
        const requestId = allTicketsRequest.current + 1;
        allTicketsRequest.current = requestId;

        try {
            setAllTicketsFetchError("");
            const data = await getBacklogTickets({
                includeSprintTickets: true,
            });
            if (allTicketsRequest.current === requestId) {
                setAllTickets(data);
            }
        } catch (error) {
            if (allTicketsRequest.current === requestId) {
                setAllTicketsFetchError(
                    error instanceof Error
                        ? error.message
                        : "Failed to load parent ticket information."
                );
            }
        }
    }, []);

    useEffect(() => {
        void fetchAllTickets();
    }, [fetchAllTickets]);

    useEffect(() => {
        void fetchTickets();
    }, [fetchTickets]);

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

    const closeTicketDetails = useCallback(() => {
        detailRequest.current += 1;
        setDetailMode(null);
        setSelectedTicket(null);
        setTicketToEdit(null);
        setTicketDetailsError("");
        setIsLoadingTicketDetails(false);
    }, []);

    const openTicketDetails = useCallback(async (ticket: BacklogTicket) => {
        const requestId = detailRequest.current + 1;
        detailRequest.current = requestId;
        setDetailMode("view");
        setSelectedTicket(ticket);
        setTicketToEdit(null);
        setTicketDetailsError("");
        setIsLoadingTicketDetails(true);

        try {
            const [data, teamData] = await Promise.all([
                getTicketDetail(ticket.id),
                getTeams({ includeInactive: true }),
            ]);
            if (detailRequest.current === requestId) {
                setSelectedTicket(data);
                setTeams(teamData);
            }
        } catch (error) {
            if (detailRequest.current === requestId) {
                setSelectedTicket(null);
                setTicketDetailsError(
                    error instanceof Error
                        ? error.message
                        : "Failed to load ticket details."
                );
            }
        } finally {
            if (detailRequest.current === requestId) {
                setIsLoadingTicketDetails(false);
            }
        }
    }, []);

    const openTicketEdit = useCallback(async (ticket: BacklogTicket) => {
        const requestId = detailRequest.current + 1;
        detailRequest.current = requestId;
        setDetailMode("edit");
        setSelectedTicket(null);
        setTicketToEdit(ticket);
        setTicketDetailsError("");
        setIsLoadingTicketDetails(true);

        try {
            const data = await getTicketDetail(ticket.id);
            if (detailRequest.current === requestId) {
                setTicketToEdit(data);
            }
        } catch (error) {
            if (detailRequest.current === requestId) {
                setTicketToEdit(null);
                setTicketDetailsError(
                    error instanceof Error
                        ? error.message
                        : "Failed to load ticket details."
                );
            }
        } finally {
            if (detailRequest.current === requestId) {
                setIsLoadingTicketDetails(false);
            }
        }
    }, []);

    const handleTicketCreated = useCallback(() => {
        setIsCreateTicketModalOpen(false);
        setSuccessMessage("Ticket created successfully!");
        void fetchTickets();
        void fetchAllTickets();
    }, [fetchAllTickets, fetchTickets]);

    const retryTickets = useCallback(() => {
        void fetchTickets();
        void fetchAllTickets();
    }, [fetchAllTickets, fetchTickets]);

    const openCreateTicket = useCallback(() => {
        setSuccessMessage("");
        setIsCreateTicketModalOpen(true);
    }, []);

    const closeCreateTicket = useCallback(() => {
        setIsCreateTicketModalOpen(false);
    }, []);

    const openDeleteTicket = useCallback((ticket: BacklogTicket) => {
        setSuccessMessage("");
        setTicketToDelete(ticket);
    }, []);

    const closeDeleteTicket = useCallback(() => {
        setTicketToDelete(null);
    }, []);

    const handleTicketDeleted = useCallback(() => {
        setTicketToDelete(null);
        setSuccessMessage("Ticket deleted successfully!");
        void fetchTickets();
        void fetchAllTickets();
    }, [fetchAllTickets, fetchTickets]);

    const handleTicketUpdated = useCallback(() => {
        setSuccessMessage("Ticket updated successfully!");
        void fetchTickets();
        void fetchAllTickets();
    }, [fetchAllTickets, fetchTickets]);

    return {
        canEditTickets,
        canDeleteTickets: permissions.canDeleteTickets,
        canReorder: permissions.canReorderTickets,
        tickets,
        allTickets,
        teams,
        searchTerm,
        setSearchTerm,
        selectedType,
        setSelectedType,
        selectedStatus,
        setSelectedStatus,
        selectedPriorityLevel,
        setSelectedPriorityLevel,
        selectedTeam,
        setSelectedTeam,
        isLoadingTeams,
        teamFetchError,
        isLoadingTickets,
        showTicketsLoading,
        ticketFetchError,
        allTicketsFetchError,
        detailMode,
        selectedTicket,
        ticketToEdit,
        ticketToDelete,
        isLoadingTicketDetails,
        ticketDetailsError,
        isCreateTicketModalOpen,
        successMessage,
        openCreateTicket,
        closeCreateTicket,
        openTicketDetails,
        openTicketEdit,
        closeTicketDetails,
        openDeleteTicket,
        closeDeleteTicket,
        handleTicketDeleted,
        handleTicketCreated,
        handleTicketUpdated,
        retryTickets,
    };
}
