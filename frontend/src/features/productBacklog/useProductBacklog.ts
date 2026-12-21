import { useAuth } from "../authentication/authContext";
import useBacklogData from "./useBacklogData";
import useBacklogModals from "./useBacklogModals";

export default function useProductBacklog() {
    const { permissions, user } = useAuth();

    const {
        refreshTickets,         // Populates tickets and allTickets
        refreshParentTickets,   // Populates allTickets
        ...backlogData
    } = useBacklogData();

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
