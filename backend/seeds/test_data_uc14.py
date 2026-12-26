"""UC-14: TC-14a. TC-14b needs a new database and no seed.
D is alpha.b.

    docker compose exec backend python -m seeds.test_data_uc14
"""
from seeds._common import Absence, User, developer, run, sprints, team, timedelta


def build():
    finished, active, _ = sprints()
    every = finished + [active]
    team("Team Alpha", every, ["alpha.a", "alpha.b"])
    team("Team Beta", every, ["beta.dev"])
    # a finished sprint with a deactivated team and a deleted developer
    team("Team Old", finished, ["old.dev"], default=False, is_active=False)
    User.objects.filter(username="old.dev").update(is_active=False)
    # D is away half of the active sprint
    Absence.objects.create(user=developer("alpha.b"), start_date=active.start_date,
                           end_date=active.start_date + timedelta(4), reason="Sick leave")


if __name__ == "__main__":
    run(build)
