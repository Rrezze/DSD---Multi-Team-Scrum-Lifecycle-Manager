import { useCallback, useState } from "react";

import useAutoReload from "../../hooks/useAutoReload";
import { useAuth } from "../authentication/authContext";
import useBacklogData from "./useBacklogData";
import useBacklogModals from "./useBacklogModals";

const RELOAD_INTERVAL_MS = 5 * 60_000;

interface UseProductBacklogOptions {
    archiveMode?: boolean;
}

export default function useProductBacklog({
    archiveMode = false,
}: UseProductBacklogOptions = {}) {
    const { permissions, user } = useAuth();

    const {
        refreshTickets,         // Populates tickets and allTickets
        refreshParentTickets,   // Populates allTickets
        reloadTickets,          // Updates both in the background
        updateTicketRow,        // Updates one ticket in both
        ...backlogData
    } = useBacklogData({ archiveMode });

    // Links useBacklogData and useBacklogModals
    const modals = useBacklogModals({
        onRefreshTickets: refreshTickets,
        onRefreshParentTickets: refreshParentTickets,
        onTicketLoaded: updateTicketRow,
    });

    const { syncTicketDetail } = modals;
    const reload = useCallback(async () => {
        const latestTickets = await reloadTickets();
        if (latestTickets) syncTicketDetail(latestTickets);
    }, [reloadTickets, syncTicketDetail]);

    // Dragging doesn't pause it: the table waits for the end of the drag by itself
    useAutoReload(reload, {
        intervalMs: RELOAD_INTERVAL_MS,
        paused: modals.isCreateTicketModalOpen
            || modals.ticketToDelete !== null
            || (modals.selectedTicket !== null && modals.detailMode === "edit"),
    });

    // The refresh button: unlike the automatic reload, it shows its errors
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [refreshError, setRefreshError] = useState("");
    const refreshNow = async () => {
        setIsRefreshing(true);
        setRefreshError("");
        try {
            await reload();
        } catch (error) {
            setRefreshError(
                error instanceof Error ? error.message : "Failed to refresh the tickets."
            );
        } finally {
            setIsRefreshing(false);
        }
    };

    return {
        isRefreshing,
        refreshError,
        refreshNow,
        canEditTickets: Boolean(user),
        canDeleteTickets: permissions.canDeleteTickets,
        canReorder: permissions.canReorderTickets,
        ...backlogData,
        refreshTickets,
        refreshParentTickets,
        ...modals,
    };
}
