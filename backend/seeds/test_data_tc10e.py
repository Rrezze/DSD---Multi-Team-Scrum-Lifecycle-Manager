"""TC-10e: a finished sprint with no sprint after it.
Do not restart the backend before the test: it would move the tickets itself.

    docker compose exec backend python -m seeds.test_data_tc10e
"""
from seeds._common import S, Sprint, run, team, ticket


def build():
    first = Sprint.objects.get()  # only "Sprint 1", which has ended
    alpha = team("Team Alpha", [first], ["alpha.a"])
    ticket("TC-10e unfinished 1", alpha, sprint=first, status=S.IN_PROGRESS)
    ticket("TC-10e unfinished 2", alpha, sprint=first)


if __name__ == "__main__":
    run(build)
