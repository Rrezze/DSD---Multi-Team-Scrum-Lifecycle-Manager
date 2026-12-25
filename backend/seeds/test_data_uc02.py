"""UC-02: TC-02a, TC-02b.

    docker compose exec backend python -m seeds.test_data_uc02
"""
from seeds._common import L, S, developer, run, ticket


def build():
    developer("dev1")
    # the first three tickets of the backlog, in this order
    ticket("TC-02b A", level=L.HIGH)
    ticket("TC-02b B", level=L.LOW)
    ticket("TC-02b C")
    # TC-02a: at least one Done ticket
    ticket("Done ticket", status=S.DONE)


if __name__ == "__main__":
    run(build)
