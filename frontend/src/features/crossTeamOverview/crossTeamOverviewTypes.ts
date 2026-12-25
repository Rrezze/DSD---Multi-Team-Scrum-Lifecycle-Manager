import type { TicketDetailsData } from "../../components/ticketDetails/viewTicket";

export interface OverviewTeam {
    id: number;
    name: string;
    done: number;
    planned: number;
    capacity: number;
}

export interface SharedTicket extends TicketDetailsData {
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
    teams: OverviewTeam[];
    tickets: SharedTicket[];
}
