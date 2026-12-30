import { useCallback, useRef, useState } from "react";

import { deleteTicket, getTicketDetail, TicketNotFoundError, updateTicket } from "./productBacklogApi";
import type { BacklogTicket, TicketDetailMode, UpdateTicketPayload } from "./productBacklogTypes";
import { trackAction } from "../../services/pendingActions";

interface UseBacklogModalsOptions {
  onRefreshTickets: () => void;
  onRefreshParentTickets: () => void;
  onTicketLoaded: (ticket: BacklogTicket) => void;
}

export default function useBacklogModals({
  onRefreshTickets,
  onRefreshParentTickets,
  onTicketLoaded,
}: UseBacklogModalsOptions) {

  // The row of the ticket in the drawer: null while the drawer is closed
  const [selectedTicket, setSelectedTicket] =
    useState<BacklogTicket | null>(null);
  // Its details from the server: null until they arrive
  const [ticketDetail, setTicketDetail] =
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
    setTicketDetail(null);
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
        setSelectedTicket(ticket);
        // Another ticket starts empty, the same one stays visible while it refreshes
        setTicketDetail((current) => (current?.id === ticket.id ? current : null));
      } else {
        // The same message shows again after every save
        setSuccessMessage("");
        // EDIT only: refresh allTickets parent list for select
        onRefreshParentTickets();
      }

      try {
        // Fetches fresh ticket details
        // EDIT: the drawer stays read-only until then, so the form never starts from old data
        const request = getTicketDetail(ticket.id);
        const freshDetail = await (isEdit ? trackAction(request) : request);
        if (detailRequest.current === requestId) {
          setTicketDetail(freshDetail);
          setDetailMode(mode);
          // The table must not contradict the drawer
          onTicketLoaded(freshDetail);
        }
      } catch (error) {
        if (detailRequest.current === requestId) {
          // The drawer shows the error, above the details if it already had them
          setTicketDetailsError(
            error instanceof Error
              ? error.message
              : "Failed to load ticket details."
          );
          // Its row is still in the table: the new list doesn't have it
          if (error instanceof TicketNotFoundError) onRefreshTickets();
        }
      }
    },
    [onRefreshParentTickets, onRefreshTickets, onTicketLoaded]
  );

  // After a reload of the list, the open ticket takes its data from there.
  // Not in edit mode: the form must not change while the user types.
  const syncTicketDetail = useCallback((tickets: BacklogTicket[]) => {
    if (detailMode === "edit") return;
    setTicketDetail((current) =>
      current && (tickets.find(({ id }) => id === current.id) ?? current)
    );
  }, [detailMode]);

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

  // If it fails, the error goes to the form, which stays open
  const saveTicketEdit = useCallback(
    async (ticketId: number, payload: UpdateTicketPayload) => {
      // The answer is the whole ticket, so the details don't need another call
      const savedTicket = await updateTicket(ticketId, payload);
      setTicketDetail(savedTicket);
      setDetailMode("view");
      onTicketLoaded(savedTicket);
      setSuccessMessage("Ticket updated successfully!");
      // Refresh tickets list: the ticket may not match the filters anymore
      onRefreshTickets();
    },
    [onRefreshTickets, onTicketLoaded]
  );

  return {
    detailMode,
    selectedTicket,
    ticketDetail,
    ticketToDelete,
    ticketDetailsError,
    isCreateTicketModalOpen,
    successMessage,
    isDeletingTicket,
    deleteTicketError,
    openCreateTicket,
    closeCreateTicket,
    syncTicketDetail,
    openTicketDetails,
    openTicketEdit,
    closeTicketDetails,
    closeTicketEdit,
    openDeleteTicket,
    closeDeleteTicket,
    handleDeleteTicket,
    handleTicketCreated,
    saveTicketEdit,
  };
}
