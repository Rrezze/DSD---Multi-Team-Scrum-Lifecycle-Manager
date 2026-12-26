"""UC-09: TC-09a to TC-09f.

    docker compose exec backend python -m seeds.test_data_uc09
"""
from seeds._common import run, sprints, team, ticket


def build():
    finished, active, (next_sprint, s8, s9) = sprints(None, "S8", "S9")
    all_sprints = finished + [active, next_sprint, s8, s9]
    alpha = team("Team Alpha", all_sprints, ["alpha.a"])
    team("Team Beta", all_sprints, ["beta.dev"])
    ticket("Active sprint task", alpha, sprint=active)
    # TC-09e: the last sprint has a ticket
    ticket("S9 task", alpha, sprint=s9)


if __name__ == "__main__":
    run(build)
