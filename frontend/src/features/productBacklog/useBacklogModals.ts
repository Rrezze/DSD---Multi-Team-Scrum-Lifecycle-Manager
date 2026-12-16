import { useCallback, useRef, useState } from "react";

import { getTicketDetail } from "./productBacklogApi";
import type { BacklogTicket, TicketDetailMode } from "./productBacklogTypes";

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
  const [ticketToEdit, setTicketToEdit] =
    useState<BacklogTicket | null>(null);
  const [isLoadingTicketDetails, setIsLoadingTicketDetails] =
    useState(false);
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

      setDetailMode(mode);
      // Populates with old data while waiting to fetch new data
      setSelectedTicket(isEdit ? null : ticket);
      // Populates with old data while waiting to fetch new data
      setTicketToEdit(isEdit ? ticket : null);
      setTicketDetailsError("");
      setIsLoadingTicketDetails(true);

      if (isEdit) {
        // EDIT only: refresh allTickets parent list for select
        onRefreshParentTickets();
      }

      try {
        // Fetches fresh ticket details
        const ticketDetail = await getTicketDetail(ticket.id);
        if (detailRequest.current === requestId) {
          if (isEdit) {
            setTicketToEdit(ticketDetail);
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

  const openDeleteTicket = useCallback(
    (ticket: BacklogTicket) => {
      setSuccessMessage("");
      setTicketToDelete(ticket);
    }, []
  );

  const closeDeleteTicket = useCallback(() => {
    setTicketToDelete(null);
  }, []);

  const handleTicketDeleted = useCallback(() => {
    setTicketToDelete(null);
    setSuccessMessage("Ticket deleted successfully!");
    // Refresh tickets list
    onRefreshTickets();
  }, [onRefreshTickets]);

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
  };
}
