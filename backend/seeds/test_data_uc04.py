"""UC-04: TC-04.

    docker compose exec backend python -m seeds.test_data_uc04
"""
from seeds._common import T, run, sprints, team, ticket


def build():
    _, active, _ = sprints()
    team_a = team("TeamA", [active], ["dev1"])
    ticket("TC-04 Epic E", type=T.EPIC, points=None)
    ticket("TC-04 Story S", team_a, type=T.STORY)
    ticket("TC-04 Task T1")
    ticket("TC-04 Task T2")


if __name__ == "__main__":
    run(build)
