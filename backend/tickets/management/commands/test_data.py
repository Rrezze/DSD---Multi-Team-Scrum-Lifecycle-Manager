"""Preconditions of the Sprint 5 acceptance tests.

    python manage.py test_data                 # data for the whole test plan
    python manage.py test_data --scenario tc10e
    python manage.py test_data --load          # adds the TC-20 volumes

It only creates what the tests assume to exist. What a test creates itself
(TeamG, dev7, Sprint 9, v.1, v.2, the unavailability periods of TC-08a...)
is left out. Run it on an empty database (docker compose down -v).
"""

from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from sprints.models import Sprint
from teams.models import Team, TeamMembership, TeamSprint, TeamSprintCapacity
from tickets.models import Ticket
from tickets.sprint_end import close_ended_sprints
from users.models import Absence
from versions.models import Version

User = get_user_model()
S, T, L = Ticket.Status, Ticket.Type, Ticket.PriorityLevel

ANCHOR = date(2026, 11, 30)  # start of "Sprint 1", created by a migration
TWO_WEEKS = timedelta(days=14)


class Command(BaseCommand):
    help = "Create the data assumed by the acceptance test pre-conditions."

    def add_arguments(self, parser):
        parser.add_argument("--today", help="Day of the test session (YYYY-MM-DD).")
        parser.add_argument("--scenario", choices=["tc10e"], help="Data for TC-10e only.")
        parser.add_argument("--load", action="store_true", help="Add the TC-20 volumes.")

    @transaction.atomic
    def handle(self, *args, **options):
        if options["load"]:
            self.load()
            return
        today = date.fromisoformat(options["today"]) if options["today"] else timezone.localdate()
        if Team.objects.exists() or Ticket.objects.exists():
            raise CommandError("The database is not empty. Run: docker compose down -v")
        self.priority = 0
        self.users, self.teams, self.sprints = {}, {}, {}
        self.version = Version.objects.get(is_current=True)
        if options["scenario"] == "tc10e":
            self.scenario_tc10e(today)
        else:
            self.full(today)

    # helpers

    def user(self, username):
        if username not in self.users:
            self.users[username] = User.objects.create(
                username=username,
                first_name=username,
                role=User.Role.DEVELOPER,
                password=make_password(None),
            )
        return self.users[username]

    def team(self, name, sprints, members=(), *, master=None, default=True, **fields):
        """A team in the given sprints, with the same members in each."""
        team = Team.objects.create(name=name, in_new_sprints=default, **fields)
        self.teams[name] = team
        for label in sprints:
            sprint = self.sprints[label]
            TeamSprint.objects.create(team=team, sprint=sprint)
            for username in members:
                TeamMembership.objects.create(
                    team=team,
                    sprint=sprint,
                    user=self.user(username),
                    role="SCRUM_MASTER" if username == master else "DEVELOPER",
                )
        if default:
            for username in members:
                user = self.user(username)
                user.default_team = team
                user.save(update_fields=["default_team"])
        return team

    def ticket(self, title, *teams, type=T.TASK, sprint=None, status=S.TODO,
               points=3, level=L.MEDIUM, parent=None, description=""):
        self.priority += 1
        ticket = Ticket.objects.create(
            title=title,
            type=type,
            status=status,
            estimate_points=points,
            priority=self.priority,
            priority_level=level,
            parent=parent,
            description=description,
            sprint=self.sprints[sprint] if sprint else None,
            completed_in_version=self.version if status == S.DONE else None,
            created_by=User.objects.get(username="po"),
        )
        ticket.teams.set([self.teams[name] for name in teams])
        return ticket

    def sprint(self, name, start):
        sprint, _ = Sprint.objects.get_or_create(
            start_date=start,
            end_date=start + TWO_WEEKS - timedelta(days=1),
            defaults={"name": name},
        )
        return sprint

    # full data set

    def full(self, today):
        index = (today - ANCHOR).days // 14
        if index < 0:
            raise CommandError("Use a date from 2026-11-30 on.")
        active = ANCHOR + index * TWO_WEEKS
        # two finished sprints, the active one and four planned ones
        slots = [("F1", -2), ("F2", -1), ("A", 0), ("N", 1), ("P", 2), ("S8", 3), ("S9", 4)]
        for label, offset in slots:
            number = index + offset + 1
            name = label if label in ("S8", "S9") else f"Sprint {number}"
            self.sprints[label] = self.sprint(name, active + offset * TWO_WEEKS)

        past = ["F1", "F2"]
        planned = ["N", "P", "S8", "S9"]
        current = ["A"] + planned
        every = past + current

        alpha = ["alpha.a", "alpha.b", "alpha.d", "tc07b.d1", "tc07c.d2"]
        self.team("Team Alpha", every, alpha)
        # tc07c.d2 is the Scrum Master of Team Alpha in the active sprint only
        TeamMembership.objects.filter(
            sprint=self.sprints["A"], user=self.users["tc07c.d2"]
        ).update(role="SCRUM_MASTER")
        self.team("Team Beta", every, ["beta.sm", "beta.dev", "tc07a.d2"], master="beta.sm")
        self.team("Team Gamma", every, ["gamma.dev"])
        self.team("TeamA", every, ["tc05a.d3"])
        self.team("Team Refined", current, ["refined.one", "refined.two"])
        self.team("Team Solo", current, ["solo.dev"])
        self.team("Team Empty", current)
        self.team("Team T", ["A"], default=False)
        self.team("Team Delta", ["F2"], ["tc05b.d4", "tc05b.d5"], default=False)
        self.team("Team Old", ["F2"], default=False, is_active=False)
        self.team("Team Temp", current)
        self.team("Team Past", every)
        for name, label, points in (
            ("Team Refined", "A", 70), ("Team Solo", "A", 20), ("Team Beta", "P", 25),
        ):
            TeamSprintCapacity.objects.create(
                team=self.teams[name], sprint=self.sprints[label], refined_points=points
            )

        # developers that are in no team
        for username in ("dev1", "tc05a.d1", "tc05a.d2", "tc07a.d1", "tc07d.x",
                         "tc07d.y", "tc07e.y2", "tc21.d"):
            self.user(username)
        # dev2 has history only: a team in the finished sprints
        for label in past:
            TeamMembership.objects.create(
                team=self.teams["TeamA"], sprint=self.sprints[label], user=self.user("dev2")
            )

        # TC-08a: one past period of alpha.d. TC-14a: alpha.b away half of the sprint
        first = self.sprints["F1"].start_date
        Absence.objects.create(user=self.users["alpha.d"], start_date=first + timedelta(1),
                               end_date=first + timedelta(2), reason="Training")
        Absence.objects.create(user=self.users["alpha.b"], start_date=active,
                               end_date=active + timedelta(4), reason="Sick leave")

        # TC-17c
        Version.objects.create(name="v.3", start_date=ANCHOR)

        self.history()
        self.backlog()
        self.sprint_tickets()
        self.summary()

    def history(self):
        """TC-13b and TC-10d, moved with the same code the application uses."""
        self.ticket("TC-13b F", "Team Beta", sprint="F1", status=S.DONE)
        m = self.ticket("TC-13b M", "Team Beta", sprint="F1", status=S.IN_PROGRESS)
        close_ended_sprints(today=self.sprints["F2"].start_date)
        m.refresh_from_db()
        m.status, m.completed_in_version = S.DONE, self.version
        m.save()
        unfinished = self.ticket("TC-10d unfinished", "Team Beta", sprint="F2",
                                 status=S.WAITING_FOR_QA)
        unfinished.assignees.set([self.users["beta.dev"]])
        close_ended_sprints(today=self.sprints["A"].start_date)

    def backlog(self):
        # TC-02b: A, B, C are the first three of the backlog, in this order
        self.priority = 0
        for letter, level in (("A", L.HIGH), ("B", L.LOW), ("C", L.MEDIUM)):
            self.ticket(f"TC-02b {letter}", level=level)
        self.priority = max(self.priority, *Ticket.objects.values_list("priority", flat=True))

        self.ticket("Fix login page", "Team Beta", type=T.BUG, points=1, level=L.HIGH)
        self.ticket("Password reset", "Team Gamma", type=T.STORY, points=8, level=L.LOW,
                    description="The user can reset the password from the login page.")
        self.ticket("TC-03b A")
        self.ticket("TC-03c A", "Team T")
        epic = self.ticket("TC-03d Epic E", type=T.EPIC, points=None)
        self.ticket("TC-03d Story S", type=T.STORY, parent=epic)
        self.ticket("TC-04 Epic E", type=T.EPIC, points=None)
        self.ticket("TC-04 Story S", "TeamA", type=T.STORY)
        self.ticket("TC-04 Task T1")
        self.ticket("TC-04 Task T2")
        self.ticket("TC-10a P", "Team Alpha", "Team Beta", points=5)

    def sprint_tickets(self):
        # Team Alpha: 6 running tickets (4 In Progress, 2 In QA) with 5 members
        statuses = [S.IN_PROGRESS] * 4 + [S.IN_QA] * 2 + [S.TODO] * 2 + [
            S.WAITING_FOR_QA, S.DONE]
        for number, status in enumerate(statuses, start=1):
            self.ticket(f"Alpha task {number}", "Team Alpha", sprint="A", status=status)
        for letter in ("N", "H", "S"):
            self.ticket(f"TC-12 {letter}", "Team Alpha", sprint="A", points=2)
        self.ticket("TC-12c S", "Team Alpha", "Team Beta", sprint="A", points=2)
        self.ticket("Beta done task", "Team Beta", sprint="A", status=S.DONE, points=5)
        self.ticket("Gamma task", "Team Gamma", sprint="A", points=5)
        self.ticket("Unassigned task", sprint="A", points=2)
        # TC-13a: Team Gamma is over capacity in the next sprint
        self.ticket("Gamma large story", "Team Gamma", type=T.STORY, sprint="N", points=40)
        self.ticket("Alpha next task", "Team Alpha", sprint="N")
        # TC-10b and TC-09e
        self.ticket("Beta planned task", "Team Beta", sprint="P", points=5)
        self.ticket("Alpha planned task", "Team Alpha", sprint="P", points=5)
        self.ticket("S9 task", "Team Alpha", sprint="S9")

    def summary(self):
        self.stdout.write(self.style.SUCCESS(
            f"Created {len(self.users)} developers, {Team.objects.count()} teams and "
            f"{Ticket.objects.count()} tickets."
        ))
        for label, sprint in self.sprints.items():
            self.stdout.write(
                f"  {label:3} {sprint.name:10} {sprint.start_date} - {sprint.end_date}"
            )

    # separate data sets

    def scenario_tc10e(self, today):
        """A finished sprint with unfinished tickets and no sprint after it."""
        first = Sprint.objects.order_by("start_date").first()
        if first is None or first.end_date >= today or Sprint.objects.count() != 1:
            raise CommandError("TC-10e needs only Sprint 1, after it has ended.")
        self.sprints["F"] = first
        self.team("Team Alpha", ["F"], ["alpha.a"])
        self.ticket("TC-10e unfinished 1", "Team Alpha", sprint="F", status=S.IN_PROGRESS)
        self.ticket("TC-10e unfinished 2", "Team Alpha", sprint="F")
        self.stdout.write(self.style.SUCCESS(f"Ready for TC-10e: see {first.name}."))

    def load(self):
        """Top up to 60 users, 10 teams and 2,000 tickets (TC-20)."""
        sprints = list(Sprint.objects.order_by("start_date"))
        for number in range(1, 61 - User.objects.filter(is_active=True).count()):
            User.objects.create(username=f"load.dev{number}", password=make_password(None))
        for number in range(1, 11 - Team.objects.filter(is_active=True).count()):
            team = Team.objects.create(name=f"Load team {number}")
            TeamSprint.objects.bulk_create(
                [TeamSprint(team=team, sprint=sprint) for sprint in sprints]
            )
        creator = User.objects.get(username="po")
        teams = list(Team.objects.filter(is_active=True))
        start = Ticket.objects.count()
        tickets = Ticket.objects.bulk_create([
            Ticket(title=f"Load ticket {n}", type=T.TASK, priority=n,
                   estimate_points=n % 8 + 1, created_by=creator)
            for n in range(start + 1, 2001)
        ])
        Ticket.teams.through.objects.bulk_create([
            Ticket.teams.through(ticket_id=t.pk, team_id=teams[i % len(teams)].pk)
            for i, t in enumerate(tickets)
        ])
        self.stdout.write(self.style.SUCCESS(
            f"Now {User.objects.filter(is_active=True).count()} users, "
            f"{len(teams)} teams and {Ticket.objects.count()} tickets."
        ))
