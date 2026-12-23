import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { capacityFixtures, sprintFixtures, teamFixtures } from "../../sprintPlanning/tests/sprintPlanning.fixtures";
import { overviewTickets, sharedTicket } from "./crossTeamOverview.fixtures";

export const overviewHandlers = [
    http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json(sprintFixtures)),
    http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json(teamFixtures)),
    http.get(`${API_ENDPOINTS.TEAMS}capacity/`, () => HttpResponse.json(capacityFixtures)),
    http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
        const sprint = Number(new URL(request.url).searchParams.get("sprint"));
        if (sprint === 4) {
            return HttpResponse.json([
                { ...sharedTicket, sprint, from_history: true, moved_to_sprint: 5 },
                { ...sharedTicket, sprint, id: 7, from_history: true, moved_to_sprint: null },
            ]);
        }
        if (sprint === 6) {
            return HttpResponse.json([{ ...sharedTicket, sprint, teams: [2], estimate_points: 29 }]);
        }
        return HttpResponse.json(sprint === 5 ? overviewTickets : []);
    }),
    http.get(API_ENDPOINTS.TICKET_DETAIL(sharedTicket.id), () =>
        HttpResponse.json({ ...sharedTicket, description: "Latest ticket description" })
    ),
];
