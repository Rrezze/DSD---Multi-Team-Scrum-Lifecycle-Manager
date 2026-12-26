"""UC-13: TC-13a, TC-13b.

    docker compose exec backend python -m seeds.test_data_uc13
"""
from seeds._common import S, T, Version, close_ended_sprints, run, sprints, team, ticket


def build():
    finished, active, (next_sprint,) = sprints(None)
    every = finished + [active, next_sprint]
    alpha = team("Team Alpha", every, ["alpha.a"])
    beta = team("Team Beta", every, ["beta.dev"])
    gamma = team("Team Gamma", every, ["gamma.dev"])

    # TC-13b: F done in Sprint 1; M moved to Sprint 2 and done there
    first, second = (finished + [active])[:2]
    ticket("TC-13b F", beta, sprint=first, status=S.DONE)
    m = ticket("TC-13b M", beta, sprint=first, status=S.IN_PROGRESS)
    close_ended_sprints(today=second.start_date)
    m.refresh_from_db()
    m.status, m.completed_in_version = S.DONE, Version.objects.get(is_current=True)
    m.save()

    # TC-13a
    ticket("Alpha done task", alpha, sprint=active, status=S.DONE, points=5)
    ticket("Beta open task", beta, sprint=active, status=S.IN_PROGRESS)
    ticket("Gamma task", gamma, sprint=active)
    ticket("Unassigned task", sprint=active, points=2)
    ticket("Shared task", alpha, beta, sprint=active)
    ticket("Gamma large story", gamma, type=T.STORY, sprint=next_sprint, points=40)
    ticket("Alpha next task", alpha, sprint=next_sprint)


if __name__ == "__main__":
    run(build)
