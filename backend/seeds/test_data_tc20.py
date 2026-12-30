"""TC-20: 60 users, 10 teams, 2,000 tickets.

    docker compose exec backend python -m seeds.test_data_tc20
"""
from seeds._common import S, T, Ticket, User, developer, run, sprints, team


def build():
    finished, active, later = sprints(None)
    every = finished + [active] + later
    for number in range(1, 58):             # plus po, em and admin = 60 users
        developer(f"load.dev{number}")
    teams = [
        team(f"Load team {n}", every, [f"load.dev{i}" for i in range(1, 58) if i % 10 == n % 10])
        for n in range(1, 11)
    ]
    creator = User.objects.get(username="po")
    statuses = list(S)
    tickets = Ticket.objects.bulk_create([
        Ticket(title=f"Load ticket {n}", type=T.TASK, priority=n, estimate_points=n % 8 + 1,
               status=statuses[n % len(statuses)] if n <= 200 else S.TODO,
               sprint=active if n <= 200 else None, created_by=creator)
        for n in range(1, 2001)
    ])
    Ticket.teams.through.objects.bulk_create([
        Ticket.teams.through(ticket_id=t.pk, team_id=teams[i % 10].pk)
        for i, t in enumerate(tickets)
    ])


if __name__ == "__main__":
    run(build)
