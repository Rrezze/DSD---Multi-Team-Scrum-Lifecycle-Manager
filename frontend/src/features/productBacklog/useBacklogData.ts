import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { trackAction } from "../../services/pendingActions";
import { getTeams } from "../teams/teamsApi";
import type { ApiTeam } from "../teams/teamsTypes";
import { getBacklogTickets } from "./productBacklogApi";
import { getSprints } from "../sprintPlanning/sprintPlanningApi";
import type { ApiSprint } from "../sprintPlanning/sprintPlanningTypes";
import type { BacklogTicket } from "./productBacklogTypes";


const SEARCH_DEBOUNCE_MS = 300;

interface UseBacklogDataOptions {
  archiveMode?: boolean;
}

export default function useBacklogData({
  archiveMode = false,
}: UseBacklogDataOptions = {}) {

  const [tickets, setTickets] = useState<BacklogTicket[]>([]);
  const [allTickets, setAllTickets] = useState<BacklogTicket[]>([]);
  const [teams, setTeams] = useState<ApiTeam[]>([]);

  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [selectedType, setSelectedType] = useState<string[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<string[]>([]);
  const [selectedPriorityLevel, setSelectedPriorityLevel] = useState<string[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<string[]>([]);

  const [isLoadingTickets, setIsLoadingTickets] = useState(true);
  const [hasLoadedTickets, setHasLoadedTickets] = useState(false);
  const [ticketFetchError, setTicketFetchError] = useState("");
  const [allTicketsFetchError, setAllTicketsFetchError] = useState("");
  // Mutable counters shared between all renders
  const ticketRequest = useRef(0);
  const allTicketsRequest = useRef(0);
  const reloadRequest = useRef(0);

  const [sprints, setSprints] = useState<ApiSprint[]>([]);
  const [isLoadingSprints, setIsLoadingSprints] = useState(true);
  const [sprintFetchError, setSprintFetchError] = useState("");

  const [isLoadingTeams, setIsLoadingTeams] = useState(true);
  const [teamFetchError, setTeamFetchError] = useState("");

  /**
   * Fires on mount and every time searchTerm changes value
   */
  useEffect(() => {
    // Starts the timer and returns the id of the timer for manual restart
    const timerId = window.setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, SEARCH_DEBOUNCE_MS);

    // Cleanup function which is fired before the next Effect call
    // If the searchTerm is edited before the timeout expires, the old timeout is deleted and a new one is started
    return () => {
      window.clearTimeout(timerId);
    };
  }, [searchTerm]);

  /**
   * Filters are active if:
   * 1. the searchTerm is not empty OR
   * 2. at least one type is selected OR
   * 3. at least one status is selected OR
   * 4. at least one priority level is selected OR
   * 5. at least one team is selected
   * Used to distinguish when no filters are active on filter change
   */
  const hasActiveFilters =
    debouncedSearchTerm.trim() !== "" ||
    selectedType.length > 0 ||
    selectedStatus.length > 0 ||
    selectedPriorityLevel.length > 0 ||
    selectedTeam.length > 0;

  const activeFilters = useMemo(() => ({
    search: debouncedSearchTerm,
    type: selectedType.join(",") || undefined,
    status: archiveMode ? undefined : selectedStatus.join(",") || undefined,
    priority_level: selectedPriorityLevel.join(",") || undefined,
    team: selectedTeam.join(",") || undefined,
    done: archiveMode,
  }), [
    debouncedSearchTerm,
    selectedType,
    selectedStatus,
    selectedPriorityLevel,
    selectedTeam,
    archiveMode,
  ]);

  /**
   * Memoized fetch for filtered tickets: used to update tickets list when filters or search changes
   * Recreated only when one of the active filter dependencies changes
   * (which in turn triggers the data-fetching useEffect).
   */
  const fetchFilteredTickets = useCallback(async (showLoading = true) => {
    // Increments request id and saves it for the current call
    const requestId = ++ticketRequest.current;

    try {
      // Starts ticket loading
      if (showLoading) setIsLoadingTickets(true);
      // Empties ticket error
      setTicketFetchError("");

      // Fetches data from backend, sending filters
      const data = await getBacklogTickets(activeFilters);

      if (ticketRequest.current === requestId) {
        // Updates ticket using only data from last request. Older results are discarded
        setTickets(data);
      }
    } catch (error) {
      if (ticketRequest.current === requestId) {
        // Shows error only for last request
        setTicketFetchError(
          error instanceof Error
            ? error.message
            : archiveMode
              ? "Failed to load archived tickets."
              : "Failed to load backlog tickets."
        );
      }
    } finally {
      if (ticketRequest.current === requestId) {
        // Stops ticket loading
        setIsLoadingTickets(false);
      }
    }
  }, [activeFilters, archiveMode]);

  /**
  * Memoized fetch for unfiltered tickets: used to update the full list of tickets used in parents assignment
  * Created on mount and never changes ref
  */
  const fetchUnfilteredBacklog = useCallback(
    async (syncFilteredTickets: boolean, showLoading = true) => {
      // Increments all request counter
      const allRequestId = ++allTicketsRequest.current;
      // Increments filtered request counter if the call has no filters (only allTickets needs update)
      const filteredRequestId = syncFilteredTickets ? ++ticketRequest.current : 0;

      // If tickets needs to be synced
      if (syncFilteredTickets) {
        // Starts ticket loading
        if (showLoading) setIsLoadingTickets(true);
        // Empties ticket error
        setTicketFetchError("");
      }

      try {
        // Empties all ticket error
        setAllTicketsFetchError("");

        // Retrieves tickets for the active view mode. When only allTickets needs them,
        // just the possible parents (BR-9): the table doesn't use the others.
        const data = await getBacklogTickets({
          done: archiveMode,
          type: syncFilteredTickets ? undefined : "EPIC,STORY",
        });

        if (allTicketsRequest.current === allRequestId) {
          // Updates allTickets only with results from most recent request
          setAllTickets(data);
        }
        if (syncFilteredTickets && ticketRequest.current === filteredRequestId) {
          // If tickets needs to be synced, updates tickets only with results from most recent request
          setTickets(data);
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Failed to load parent ticket information.";

        if (allTicketsRequest.current === allRequestId) {
          setAllTicketsFetchError(message);
        }
        if (syncFilteredTickets && ticketRequest.current === filteredRequestId) {
          setTicketFetchError(
            error instanceof Error
              ? error.message
              : archiveMode
                ? "Failed to load archived tickets."
                : "Failed to load backlog tickets."
          );
        }
      } finally {
        if (syncFilteredTickets && ticketRequest.current === filteredRequestId) {
          // Stops ticket loading
          setIsLoadingTickets(false);
          setHasLoadedTickets(true);
        }
      }
    },
    [archiveMode]
  );

  /**
   * Fires on mount and every time that hasActiveFilters, or one of the fetch functions changes
   * If no filter applied (e.g, on mount): populates tickets and allTickets
   * If filter applied: populates only tickets
   */
  useEffect(() => {
    // If at least some filters are active
    if (hasActiveFilters) {
      // Populates tickets only
      void fetchFilteredTickets();
    } else {
      // Populates both tickets and allTickets
      void fetchUnfilteredBacklog(true);
    }
  }, [
    hasActiveFilters,
    fetchFilteredTickets,
    fetchUnfilteredBacklog
  ]);

  /**
   * Fires only on mount
   */
  useEffect(() => {
    let isMounted = true;

    // Fetch team function call
    // Wrapped in an async void function to avoid the need to wrap useEffect
    void (async () => {
      try {
        // Starts team loading
        setIsLoadingTeams(true);
        // Empties team error
        setTeamFetchError("");
        // Retrieves teams from backend, inactive included
        const data = await getTeams({ includeInactive: true });

        if (isMounted) {
          // Updates teams list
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
          // Stops team loading
          setIsLoadingTeams(false);
        }
      }
    })();

    // Cleanup function which is fired on component unmount, to prevent state updates after the component is destroyed
    return () => {
      isMounted = false;
    };
  }, []);

  // Fires only on mount. Finished sprints are included: a Done ticket can be in one
  useEffect(() => {
    let isMounted = true;

    void (async () => {
      try {
        const data = await getSprints();
        if (isMounted) setSprints(data);
      } catch (error) {
        if (isMounted) {
          setSprintFetchError(
            error instanceof Error ? error.message : "Failed to load sprints."
          );
        }
      } finally {
        if (isMounted) setIsLoadingSprints(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  // Callback to refresh tickets after creating, editing or deleting one.
  // The old list stays on the page and the save spinner stays on until the
  // new list is there. After an error there is no old list (showLoading).
  const refreshTickets = useCallback((showLoading = false) => {
    if (hasActiveFilters) {
      // 2 parallel calls
      // Updates tickets
      void trackAction(fetchFilteredTickets(showLoading));
      // Updates allTickets
      void fetchUnfilteredBacklog(false);
    } else {
      // Updates tickets and allTickets in a single call
      void trackAction(fetchUnfilteredBacklog(true, showLoading));
    }
  }, [
    hasActiveFilters,
    fetchFilteredTickets,
    fetchUnfilteredBacklog
  ]);

  // Callback to refresh allTickets
  const refreshParentTickets = useCallback(() => {
    // Updates allTickets
    void fetchUnfilteredBacklog(false);
  }, [
    fetchUnfilteredBacklog
  ]);

  // Callback to reload everything in the background (tickets with the current
  // filters, teams and sprints):
  // no spinner, and after an error (thrown) the page keeps what it has.
  // Returns the unfiltered tickets, or null if the result was already too old:
  // the open ticket takes its data from there, and must not go back in time.
  const reloadAll = useCallback(async () => {
    const reloadId = ++reloadRequest.current;
    const ticketRequestId = ticketRequest.current;
    const allRequestId = allTicketsRequest.current;

    const [all, filtered, latestTeams, latestSprints] = await Promise.all([
      getBacklogTickets({ done: archiveMode }),
      hasActiveFilters ? getBacklogTickets(activeFilters) : null,
      getTeams({ includeInactive: true }),
      getSprints(),
    ]);
    if (reloadRequest.current !== reloadId) return null;

    setTeams(latestTeams);
    setTeamFetchError("");
    setSprints(latestSprints);
    setSprintFetchError("");

    // Skipped if the same list was requested again in the meantime (new filter, saved ticket)
    const isLatest = allTicketsRequest.current === allRequestId;
    if (isLatest) {
      setAllTickets(all);
      setAllTicketsFetchError("");
    }
    if (ticketRequest.current === ticketRequestId) {
      setTickets(filtered ?? all);
      setTicketFetchError("");
      setHasLoadedTickets(true);
    }
    return isLatest ? all : null;
  }, [activeFilters, archiveMode, hasActiveFilters]);

  // Callback to keep the new order that the table saved after a drag
  const showReorderedTickets = useCallback((reordered: BacklogTicket[]) => {
    // A reload that started before the drag has the old order
    ++reloadRequest.current;
    setTickets(reordered);
  }, []);

  // Callback to show the latest data of one ticket in its row, without loading the list
  const updateTicketRow = useCallback((fresh: BacklogTicket) => {
    const update = (current: BacklogTicket[]) =>
      current.map((ticket) => (ticket.id === fresh.id ? fresh : ticket));
    setTickets(update);
    // The rows of its children take the parent title from here
    setAllTickets(update);
  }, []);

  return {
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
    // Later loads (search, filters) keep the rest of the page visible
    isFirstLoad: !hasLoadedTickets || isLoadingTeams,
    ticketFetchError,
    allTicketsFetchError,
    sprints,
    isLoadingSprints,
    sprintFetchError,
    refreshTickets,
    refreshParentTickets,
    updateTicketRow,
    reloadAll,
    showReorderedTickets,
    retryTickets: () => refreshTickets(true),
  };
}