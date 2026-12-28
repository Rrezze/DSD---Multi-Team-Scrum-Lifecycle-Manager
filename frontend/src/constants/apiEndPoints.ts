const API_ENDPOINTS = {
    LOGIN: "/api/auth/login/",
    TICKETS: "/api/tickets/",
    TICKETS_REORDER: "/api/tickets/reorder/",
    TICKET_DETAIL: (id: number) => `/api/tickets/${id}/`,
    SPRINTS: "/api/sprints/",
    SPRINT_DETAIL: (sprintId: number) => `/api/sprints/${sprintId}/`,
    TEAMS: "/api/teams/",
    USERS: "/api/users/",
    USER_DETAIL: (userId: number) => `/api/users/${userId}/`,
    USER_ABSENCES: (userId: number) => `/api/users/${userId}/absences/`,
    ABSENCES: "/api/absences/",
    ABSENCE_DETAIL: (absenceId: number) => `/api/absences/${absenceId}/`,
    VERSIONS: "/api/versions/",
    VERSION_DETAIL: (versionId: number) => `/api/versions/${versionId}/`,
};

export default API_ENDPOINTS;