"""UC-06: TC-06a, TC-06b, TC-06c, TC-06d. dev7 is made by TC-06a.
The Admin role does not exist in the code: log in as em.

    docker compose exec backend python -m seeds.test_data_uc06
"""
from seeds._common import run, sprints, team


def build():
    finished, active, _ = sprints()
    team("TeamA", [active], ["dev1"])
    # TC-06c: dev2 has history (a team in a finished sprint)
    team("Team History", finished, ["dev2"], default=False)


if __name__ == "__main__":
    run(build)
