"""UC-08: TC-08a, TC-08b, TC-08c, TC-08d. D is alpha.d, the deleted developer is dev2.

    docker compose exec backend python -m seeds.test_data_uc08
"""
from seeds._common import Absence, User, developer, run, sprints, team, timedelta


def build():
    finished, active, later = sprints(None)
    team("Team Alpha", finished + [active] + later, ["alpha.a", "alpha.d"])
    # TC-08a: one past period
    first = finished[-1].start_date
    Absence.objects.create(user=developer("alpha.d"), start_date=first + timedelta(1),
                           end_date=first + timedelta(2), reason="Training")
    # TC-08b: a deleted (deactivated) developer
    team("Team History", finished, ["dev2"], default=False)
    User.objects.filter(username="dev2").update(is_active=False)


if __name__ == "__main__":
    run(build)
