"""UC-12: TC-12a to TC-12d. Developers: alpha.a, beta.dev, gamma.dev.

    docker compose exec backend python -m seeds.test_data_uc12
"""
from seeds._common import run, sprints, team, ticket


def build():
    _, active, _ = sprints()
    alpha = team("Team Alpha", [active], ["alpha.a", "alpha.b"])
    beta = team("Team Beta", [active], ["beta.dev"])
    team("Team Gamma", [active], ["gamma.dev"])
    for letter in ("N", "H", "S"):
        ticket(f"TC-12 {letter}", alpha, sprint=active)
    ticket("TC-12c S", alpha, beta, sprint=active)


if __name__ == "__main__":
    run(build)
