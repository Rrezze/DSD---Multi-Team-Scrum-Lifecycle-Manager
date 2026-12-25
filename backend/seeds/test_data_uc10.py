"""UC-10: TC-10a, TC-10b, TC-10c, TC-10d. TC-10e has its own file.

    docker compose exec backend python -m seeds.test_data_uc10
"""
from seeds._common import S, close_ended_sprints, developer, refined, run, sprints, team, ticket


def build():
    finished, active, (next_sprint, later) = sprints(None, None)
    every = finished + [active, next_sprint, later]
    alpha = team("Team Alpha", every, ["alpha.a"])
    beta = team("Team Beta", every, ["beta.dev"])

    # TC-10d: unfinished in the last finished sprint, moved by the application code
    unfinished = ticket("TC-10d unfinished", beta, sprint=finished[-1], status=S.WAITING_FOR_QA)
    unfinished.assignees.set([developer("beta.dev")])
    close_ended_sprints(today=active.start_date)

    # TC-10a
    ticket("TC-10a P", alpha, beta, points=5)
    ticket("Backlog task", alpha)
    # TC-10b: planned sprint, Team Beta with a refined capacity
    refined(beta, next_sprint, 25)
    ticket("Alpha planned task", alpha, sprint=next_sprint, points=5)
    ticket("Beta planned task", beta, sprint=next_sprint, points=5)
    # TC-10c: active sprint with some Done tickets
    ticket("Alpha done task", alpha, sprint=active, status=S.DONE)
    ticket("Alpha open task", alpha, sprint=active)
    ticket("Beta open task", beta, sprint=active, status=S.IN_PROGRESS)


if __name__ == "__main__":
    run(build)
