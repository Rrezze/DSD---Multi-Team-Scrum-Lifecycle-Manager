"""UC-07: TC-07a to TC-07h.
In TC-07e use Team Refined where the plan says Team Alpha.

    docker compose exec backend python -m seeds.test_data_uc07
"""
from seeds._common import developer, refined, run, sprints, team


def build():
    finished, active, (next_sprint,) = sprints(None)
    current = [active, next_sprint]
    every = finished + current

    alpha = team("Team Alpha", every, ["alpha.a", "alpha.b", "tc07b.d1", "tc07c.d2"])
    # TC-07c: D2 is the Scrum Master of Team Alpha in the active sprint
    alpha.team_memberships.filter(sprint=active, user__username="tc07c.d2").update(role="SCRUM_MASTER")
    team("Team Beta", every, ["beta.sm", "beta.dev", "tc07a.d2"], master="beta.sm")

    # TC-07e, TC-07g
    refined(team("Team Refined", current, ["refined.one", "refined.two"]), active, 70)
    refined(team("Team Solo", current, ["solo.dev"]), active, 20)
    team("Team Empty", current)

    # developers in no team: D1, X, Y, Y2
    for username in ("tc07a.d1", "tc07d.x", "tc07d.y", "tc07e.y2"):
        developer(username)


if __name__ == "__main__":
    run(build)
