import type { TicketDetailsData } from "../../components/ticketDetails/viewTicket";

export interface OverviewTeam {
    id: number;
    name: string;
    done: number;
    planned: number;
    capacity: number;
}

export interface OverviewTicket extends TicketDetailsData {
    outcome?: string;
}

export interface SprintOverview {
    id: number;
    name: string;
    dates: string;
    duration: string;
    status: "Active" | "Upcoming" | "Finished";
    done: number;
    inProgress: number;
    unassigned: number;
    unassignedCount: number;
    teams: OverviewTeam[];
    tickets: OverviewTicket[];
}
