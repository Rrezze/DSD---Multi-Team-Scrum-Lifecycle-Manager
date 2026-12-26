"""UC-16: TC-16a to TC-16e. The Scrum Master is alpha.sm, the Developer alpha.a.

    docker compose exec backend python -m seeds.test_data_uc16
"""
from seeds._common import run, sprints, team, ticket


def build():
    _, active, (next_sprint,) = sprints(None)
    alpha = team("Team Alpha", [active, next_sprint], ["alpha.sm", "alpha.a"], master="alpha.sm")
    team("Team Beta", [active, next_sprint], ["beta.dev"])
    ticket("Alpha task", alpha, sprint=active)
    ticket("Backlog task 1")
    ticket("Backlog task 2")


if __name__ == "__main__":
    run(build)
