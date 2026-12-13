import { productBacklogHandlers } from
    "../../features/productBacklog/tests/productBacklog.handlers";
import { usersHandlers } from
    "../../features/users/tests/users.handlers";
import { teamsHandlers } from
    "../../features/teams/tests/teams.handlers";

import { loginHandlers } from "../../features/authentication/tests/authentication.handlers";

export const handlers = [
    ...loginHandlers,
    ...productBacklogHandlers,
    ...teamsHandlers,
    ...usersHandlers,
];