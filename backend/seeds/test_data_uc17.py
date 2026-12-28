"""UC-17: TC-17a, TC-17b, TC-17c. v.1 and v.2 are made by TC-17a.
Before TC-17c, with v.2 active, log in as alpha.a and move a ticket to Done.

    docker compose exec backend python -m seeds.test_data_uc17
"""
from seeds._common import Version, run, sprints, team, ticket


def build():
    _, active, _ = sprints()
    alpha = team("Team Alpha", [active], ["alpha.a"])
    ticket("Task for version v.2", alpha, sprint=active)
    # TC-17c: a version that no ticket uses
    Version.objects.create(name="v.3", start_date=active.start_date)


if __name__ == "__main__":
    run(build)
