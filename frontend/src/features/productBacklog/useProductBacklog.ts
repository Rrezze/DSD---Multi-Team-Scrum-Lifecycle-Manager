import { useAuth } from "../authentication/authContext";
import useBacklogData from "./useBacklogData";
import useBacklogModals from "./useBacklogModals";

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
        ...backlogData
    } = useBacklogData({ archiveMode });

    // Links useBacklogData and useBacklogModals
    const modals = useBacklogModals({
        onRefreshTickets: refreshTickets,
        onRefreshParentTickets: refreshParentTickets,
    });

    return {
        canEditTickets: Boolean(user),
        canDeleteTickets: permissions.canDeleteTickets,
        canReorder: permissions.canReorderTickets,
        ...backlogData,
        refreshTickets,
        refreshParentTickets,
        ...modals,
    };
}
