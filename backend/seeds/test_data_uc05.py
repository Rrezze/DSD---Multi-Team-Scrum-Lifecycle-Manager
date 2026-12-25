"""UC-05: TC-05a, TC-05b, TC-05c, TC-05d. TeamG and Team Omega are made by the tests.

    docker compose exec backend python -m seeds.test_data_uc05
"""
from seeds._common import developer, run, sprints, team


def build():
    finished, active, (next_sprint,) = sprints(None)
    current = [active, next_sprint]
    every = finished + current

    team("Team Alpha", every, ["alpha.a"])
    team("Team Gamma", every, ["gamma.dev"])
    team("TeamA", every, ["tc05a.d3"])          # D3
    developer("tc05a.d1")                       # D1
    developer("tc05a.d2")                       # D2
    # TC-05b
    team("Team Delta", [finished[-1]], ["tc05b.d4", "tc05b.d5"], default=False)
    team("Team Old", [finished[-1]], default=False, is_active=False)
    # TC-05d
    team("Team Temp", current)
    team("Team Past", every)


if __name__ == "__main__":
    run(build)
