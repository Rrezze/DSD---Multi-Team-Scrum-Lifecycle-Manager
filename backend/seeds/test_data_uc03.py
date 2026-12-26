"""UC-03: TC-03a, TC-03b, TC-03c, TC-03d.

    docker compose exec backend python -m seeds.test_data_uc03
"""
from seeds._common import L, S, T, run, sprints, team, ticket


def build():
    _, active, (next_sprint,) = sprints(None)
    alpha = team("Team Alpha", [active, next_sprint], ["alpha.a"])
    beta = team("Team Beta", [active, next_sprint], ["beta.dev"])
    # TC-03c: Team T is not in the planned sprint
    team_t = team("Team T", [active], default=False)

    # TC-03a: "login" in one title and in one other description only
    ticket("Fix login page", beta, type=T.BUG, points=1, level=L.HIGH)
    ticket("Password reset", alpha, type=T.STORY, points=8, level=L.LOW,
           description="The user can reset the password from the login page.")
    ticket("Running task", alpha, sprint=active, status=S.IN_PROGRESS, points=5)

    ticket("TC-03b A")
    ticket("TC-03c A", team_t)
    epic = ticket("TC-03d Epic E", type=T.EPIC, points=None)
    ticket("TC-03d Story S", type=T.STORY, parent=epic)


if __name__ == "__main__":
    run(build)
