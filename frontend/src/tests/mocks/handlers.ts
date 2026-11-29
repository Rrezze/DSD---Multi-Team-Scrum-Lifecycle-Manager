import { productBacklogHandlers } from
    "../../features/productBacklog/tests/productBacklog.handlers";
import { createUsersHandlers } from
    "../../features/users/tests/users.handlers";

import { loginHandlers } from "../../features/authentication/tests/authentication.handlers";

export const handlers = [
    ...loginHandlers,
    ...productBacklogHandlers,
    ...createUsersHandlers(),
];