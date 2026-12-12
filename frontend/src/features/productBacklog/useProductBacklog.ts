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

    const [isLoadingTeams, setIsLoadingTeams] = useState(true);
    const [teamFetchError, setTeamFetchError] = useState("");

    const [detailMode, setDetailMode] =
        useState<TicketDetailMode>(null);
    const [selectedTicket, setSelectedTicket] =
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
    }, [
        searchTerm,
        selectedType,
        selectedStatus,
        selectedPriorityLevel,
        selectedTeam,
    ]);

    const fetchAllTickets = useCallback(async () => {
        try {
            const data = await getBacklogTickets({
                includeSprintTickets: true,
            });
            setAllTickets(data);
        } catch (error) {
            console.error("Failed to load parent ticket information:", error);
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

    const openCreateTicket = useCallback(() => {
        setSuccessMessage("");
        setIsCreateTicketModalOpen(true);
    }, []);

    const closeCreateTicket = useCallback(() => {
        setIsCreateTicketModalOpen(false);
    }, []);

    const handleTicketUpdated = useCallback(() => {
        setSuccessMessage("Ticket updated successfully!");
        void fetchTickets();
        void fetchAllTickets();
    }, [fetchAllTickets, fetchTickets]);

    return {
        canEditTickets,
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
        detailMode,
        selectedTicket,
        ticketToEdit,
        isLoadingTicketDetails,
        ticketDetailsError,
        isCreateTicketModalOpen,
        successMessage,
        openCreateTicket,
        closeCreateTicket,
        openTicketDetails,
        openTicketEdit,
        closeTicketDetails,
        handleTicketCreated,
        handleTicketUpdated,
        retryTickets: fetchTickets,
    };
}
