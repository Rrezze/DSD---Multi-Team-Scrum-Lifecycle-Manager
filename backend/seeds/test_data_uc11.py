"""UC-11: TC-11a, TC-11b, TC-11c. Log in as alpha.a for the Developer steps.

    docker compose exec backend python -m seeds.test_data_uc11
"""
from seeds._common import S, Version, run, sprints, team, ticket


def build():
    _, active, _ = sprints()
    alpha = team("Team Alpha", [active], ["alpha.a", "alpha.b", "alpha.c", "alpha.d", "alpha.e"])
    beta = team("Team Beta", [active], ["beta.dev"])
    # TC-11c: the current version is v.1
    Version.objects.update(is_current=False)
    Version.objects.create(name="v.1", start_date=active.start_date, is_current=True)
    # TC-11b: 6 tickets In Progress or In QA, and some To Do
    statuses = [S.IN_PROGRESS] * 4 + [S.IN_QA] * 2 + [S.TODO] * 3 + [S.WAITING_FOR_QA, S.DONE]
    for number, status in enumerate(statuses, start=1):
        ticket(f"Alpha task {number}", alpha, sprint=active, status=status)
    ticket("Beta task", beta, sprint=active)


if __name__ == "__main__":
    run(build)
