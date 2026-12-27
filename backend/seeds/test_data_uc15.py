"""UC-15: TC-15.

    docker compose exec backend python -m seeds.test_data_uc15
"""
from seeds._common import S, run, sprints, team, ticket


def build():
    _, active, _ = sprints()
    alpha = team("Team Alpha", [active], ["alpha.a"])
    ticket("Sprint task 1", alpha, sprint=active)
    ticket("Sprint task 2", alpha, sprint=active, status=S.IN_PROGRESS)


if __name__ == "__main__":
    run(build)
