import { useCallback, useRef, useState } from "react";

import { deleteTicket, getTicketDetail } from "./productBacklogApi";
import type { BacklogTicket, TicketDetailMode } from "./productBacklogTypes";
import { trackAction } from "../../services/pendingActions";

interface UseBacklogModalsOptions {
  onRefreshTickets: () => void;
  onRefreshParentTickets: () => void;
}

export default function useBacklogModals({
  onRefreshTickets,
  onRefreshParentTickets,
}: UseBacklogModalsOptions) {

  // The ticket in the drawer: null while the drawer is closed
  const [selectedTicket, setSelectedTicket] =
    useState<BacklogTicket | null>(null);
  const [detailMode, setDetailMode] =
    useState<TicketDetailMode>("view");
  const [ticketToDelete, setTicketToDelete] =
    useState<BacklogTicket | null>(null);
  const [isDeletingTicket, setIsDeletingTicket] = useState(false);
  const [deleteTicketError, setDeleteTicketError] = useState("");
  const [ticketDetailsError, setTicketDetailsError] = useState("");
  const detailRequest = useRef(0);

  const [isCreateTicketModalOpen, setIsCreateTicketModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const closeTicketDetails = useCallback(() => {
    ++detailRequest.current;
    setSelectedTicket(null);
    setTicketDetailsError("");
  }, []);

  // Back to the read-only details
  const closeTicketEdit = useCallback(() => setDetailMode("view"), []);

  const loadTicket = useCallback(
    async (ticket: BacklogTicket, mode: "view" | "edit") => {
      const isEdit = mode === "edit";
      const requestId = ++detailRequest.current;

      setTicketDetailsError("");
      if (!isEdit) {
        setDetailMode(mode);
        // Populates with old data while waiting to fetch new data
        setSelectedTicket(ticket);
      } else {
        // EDIT only: refresh allTickets parent list for select
        onRefreshParentTickets();
      }

      try {
        // Fetches fresh ticket details
        // EDIT: the drawer stays read-only until then, so the form never starts from old data
        const request = getTicketDetail(ticket.id);
        const ticketDetail = await (isEdit ? trackAction(request) : request);
        if (detailRequest.current === requestId) {
          setSelectedTicket(ticketDetail);
          setDetailMode(mode);
        }
      } catch (error) {
        if (detailRequest.current === requestId) {
          // The drawer keeps the data it has and shows the error
          setTicketDetailsError(
            error instanceof Error
              ? error.message
              : "Failed to load ticket details."
          );
        }
      }
    },
    [onRefreshParentTickets]
  );

  const openTicketDetails = useCallback(
    (ticket: BacklogTicket) => loadTicket(ticket, "view"),
    [loadTicket]
  );

  const openTicketEdit = useCallback(
    (ticket: BacklogTicket) => loadTicket(ticket, "edit"),
    [loadTicket]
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
        // With the drawer open, only its own ticket can be deleted
        closeTicketDetails();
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
      closeTicketDetails,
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
    ticketToDelete,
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
    closeTicketEdit,
    openDeleteTicket,
    closeDeleteTicket,
    handleDeleteTicket,
    handleTicketCreated,
    handleTicketUpdated,
  };
}
