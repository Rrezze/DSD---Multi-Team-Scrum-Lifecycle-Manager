import { useCallback, useRef, useState } from "react";

import { deleteTicket, getTicketDetail } from "./productBacklogApi";
import type { BacklogTicket, TicketDetailMode } from "./productBacklogTypes";
import useDelayedFlag from "../../hooks/useDelayedFlag";
import { trackAction } from "../../services/pendingActions";

interface UseBacklogModalsOptions {
  onRefreshTickets: () => void;
  onRefreshParentTickets: () => void;
}

export default function useBacklogModals({
  onRefreshTickets,
  onRefreshParentTickets,
}: UseBacklogModalsOptions) {

  const [detailMode, setDetailMode] =
    useState<TicketDetailMode>(null);
  const [selectedTicket, setSelectedTicket] =
    useState<BacklogTicket | null>(null);
  const [ticketToDelete, setTicketToDelete] =
    useState<BacklogTicket | null>(null);
  const [isDeletingTicket, setIsDeletingTicket] = useState(false);
  const [deleteTicketError, setDeleteTicketError] = useState("");
  const [ticketToEdit, setTicketToEdit] =
    useState<BacklogTicket | null>(null);
  const [isLoadingTicketDetails, setIsLoadingTicketDetails] =
    useState(false);
  const showTicketDetailsLoading = useDelayedFlag(isLoadingTicketDetails);
  const [ticketDetailsError, setTicketDetailsError] = useState("");
  const detailRequest = useRef(0);

  const [isCreateTicketModalOpen, setIsCreateTicketModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const closeTicketDetails = useCallback(() => {
    ++detailRequest.current;
    setDetailMode(null);
    setSelectedTicket(null);
    setTicketToEdit(null);
    setTicketDetailsError("");
    setIsLoadingTicketDetails(false);
  }, []);

  const openTicketModal = useCallback(
    async (ticket: BacklogTicket, mode: "view" | "edit") => {
      const isEdit = mode === "edit";
      const requestId = ++detailRequest.current;

      setTicketDetailsError("");
      if (!isEdit) {
        setDetailMode(mode);
        // Populates with old data while waiting to fetch new data
        setSelectedTicket(ticket);
        setTicketToEdit(null);
        setIsLoadingTicketDetails(true);
      } else {
        // EDIT only: refresh allTickets parent list for select
        onRefreshParentTickets();
      }

      try {
        // Fetches fresh ticket details
        // EDIT: the ticket window stays open under the spinner until then
        const request = getTicketDetail(ticket.id);
        const ticketDetail = await (isEdit ? trackAction(request) : request);
        if (detailRequest.current === requestId) {
          if (isEdit) {
            setSelectedTicket(null);
            setTicketToEdit(ticketDetail);
            setDetailMode("edit");
          } else {
            setSelectedTicket(ticketDetail);
          }
        }
      } catch (error) {
        if (detailRequest.current === requestId) {
          // Empties the data in case of error
          setSelectedTicket(null);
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
    },
    [onRefreshParentTickets]
  );

  const openTicketDetails = useCallback(
    (ticket: BacklogTicket) => openTicketModal(ticket, "view"),
    [openTicketModal]
  );

  const openTicketEdit = useCallback(
    (ticket: BacklogTicket) => openTicketModal(ticket, "edit"),
    [openTicketModal]
  );

  const openCreateTicket = useCallback(() => {
    setSuccessMessage("");
    // Refresh allTickets parent list for select
    onRefreshParentTickets();
    setIsCreateTicketModalOpen(true);
  }, [onRefreshParentTickets]);

  const closeCreateTicket = useCallback(() => {
    setIsCreateTicketModalOpen(false);
  }, []);

  const handleTicketCreated = useCallback(() => {
    setIsCreateTicketModalOpen(false);
    setSuccessMessage("Ticket created successfully!");
    // Refresh tickets list
    onRefreshTickets();
  }, [onRefreshTickets]);

  const openDeleteTicket = useCallback((ticket: BacklogTicket) => {
    setSuccessMessage("");
    setDeleteTicketError("");
    setTicketToDelete(ticket);
  }, []);

  const closeDeleteTicket = useCallback(() => {
    if (isDeletingTicket) return;
    setTicketToDelete(null);
    setDeleteTicketError("");
  }, [isDeletingTicket]);

  const handleDeleteTicket = useCallback(
    async (onSuccess?: () => void) => {
      if (!ticketToDelete || isDeletingTicket) return;

      setIsDeletingTicket(true);
      setDeleteTicketError("");
      try {
        await deleteTicket(ticketToDelete.id);
        setTicketToDelete(null);
        setSuccessMessage("Ticket deleted successfully!");
        onRefreshTickets();
        onSuccess?.();
      } catch (error) {
        setDeleteTicketError(
          error instanceof Error ? error.message : "Failed to delete ticket."
        );
      } finally {
        setIsDeletingTicket(false);
      }
    },
    [
      ticketToDelete,
      isDeletingTicket,
      onRefreshTickets
    ]
  );

  const handleTicketUpdated = useCallback(() => {
    setSuccessMessage("Ticket updated successfully!");
    // Refresh tickets list
    onRefreshTickets();
  }, [onRefreshTickets]);

  return {
    detailMode,
    selectedTicket,
    ticketToEdit,
    ticketToDelete,
    isLoadingTicketDetails,
    showTicketDetailsLoading,
    ticketDetailsError,
    isCreateTicketModalOpen,
    successMessage,
    isDeletingTicket,
    deleteTicketError,
    openCreateTicket,
    closeCreateTicket,
    openTicketDetails,
    openTicketEdit,
    closeTicketDetails,
    openDeleteTicket,
    closeDeleteTicket,
    handleDeleteTicket,
    handleTicketCreated,
    handleTicketUpdated,
  };
}
