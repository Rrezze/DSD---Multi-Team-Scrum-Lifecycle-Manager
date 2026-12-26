"""TC-19, TC-21, TC-22, TC-23, TC-24. TC-18 is in uc01, TC-20 has its own file.

    docker compose exec backend python -m seeds.test_data_nfr
"""
from seeds._common import developer, run, sprints, team, ticket


def build():
    _, active, _ = sprints()
    alpha = team("Team Alpha", [active], ["alpha.a"])
    team("Team Beta", [active], ["beta.dev"])
    developer("tc21.d")                     # D of TC-21
    ticket("TC-21 A", alpha)
    ticket("Sprint task", alpha, sprint=active)


if __name__ == "__main__":
    run(build)
