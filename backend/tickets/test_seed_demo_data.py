from datetime import date
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.test import APITestCase

from sprints.models import Sprint
from teams.models import Team, TeamMembership, TeamSprint
from versions.models import Version

from .demo_data import EMAIL_DOMAIN, PEOPLE, TEAMS, demo_tickets
from .models import SprintHistory, Ticket
from .sprint_end import close_ended_sprints

TODAY = date(2026, 12, 22)


def seed(*args):
    out = StringIO()
    call_command("seed_demo_data", "--today", TODAY.isoformat(), *args, stdout=out)
    return out.getvalue()


class SeedDemoDataTests(APITestCase):
    def test_creates_users_teams_sprints_and_tickets(self):
        output = seed()
        self.assertIn("Created", output)
        User = get_user_model()
        demo_users = User.objects.filter(email__endswith=f"@{EMAIL_DOMAIN}")
        self.assertEqual(demo_users.count(), len(PEOPLE))
        # all developers: po and em stay the Product Owner and the Engineering
        # Manager, and nobody can log in with a password
        self.assertEqual(
            set(demo_users.values_list("role", flat=True)), {User.Role.DEVELOPER}
        )
        self.assertEqual(
            User.objects.filter(role=User.Role.PRODUCT_OWNER).count(), 1
        )
        self.assertFalse(any(user.has_usable_password() for user in demo_users))

        self.assertEqual(Team.objects.filter(name__in=TEAMS).count(), len(TEAMS))
        # the fixed Sprint 1 is used, the other slots around today are created
        sprints = Sprint.objects.order_by("start_date")
        self.assertEqual(sprints.count(), 6)
        self.assertEqual(sprints.filter(name="Sprint 1").count(), 1)
        self.assertTrue(sprints.filter(start_date__lte=TODAY, end_date__gte=TODAY).exists())
        for sprint in sprints:
            self.assertEqual(TeamSprint.objects.filter(sprint=sprint).count(), len(TEAMS))
            # one Scrum Master per team in every sprint
            self.assertEqual(
                TeamMembership.objects.filter(
                    sprint=sprint, role=TeamMembership.Role.SCRUM_MASTER
                ).count(),
                len(TEAMS),
            )

        tickets = demo_tickets()
        self.assertGreater(tickets.count(), 100)
        self.assertEqual(set(tickets.values_list("type", flat=True)), set(Ticket.Type.values))
        active_version = Version.objects.get(is_current=True)
        self.assertFalse(
            tickets.filter(type=Ticket.Type.BUG, found_in__isnull=True).exists()
        )
        self.assertFalse(
            tickets.filter(type=Ticket.Type.BUG)
            .exclude(found_in=active_version)
            .exists()
        )
        self.assertEqual(
            set(tickets.values_list("status", flat=True)), set(Ticket.Status.values)
        )
        self.assertTrue(tickets.filter(sprint__isnull=True).exists())
        self.assertTrue(tickets.filter(sprint__end_date__lt=TODAY).exists())
        self.assertTrue(tickets.filter(sprint__start_date__gt=TODAY).exists())

    def test_finished_sprints_have_moved_and_carried_over_tickets(self):
        seed()
        self.assertTrue(SprintHistory.objects.exists())
        # carried over twice, and one went back to the backlog
        twice = [t for t in demo_tickets() if t.sprint_history.count() >= 2]
        self.assertTrue(twice)
        self.assertTrue(
            demo_tickets().filter(sprint__isnull=True, sprint_history__isnull=False).exists()
        )
        # nothing unfinished is left in a finished sprint
        self.assertFalse(
            demo_tickets()
            .filter(sprint__end_date__lt=TODAY)
            .exclude(status=Ticket.Status.DONE)
            .exists()
        )
        self.assertEqual(close_ended_sprints(today=TODAY), 0)

    def assert_backlog_not_started(self):
        backlog = demo_tickets().filter(sprint__isnull=True)
        self.assertTrue(backlog.exists())
        for ticket in backlog:
            self.assertEqual(ticket.status, Ticket.Status.TODO, ticket.title)

    def test_tickets_in_the_backlog_are_not_started(self):
        seed()
        self.assert_backlog_not_started()

    def test_started_epics_are_in_the_active_sprint_without_points(self):
        seed()
        epics = demo_tickets().filter(type=Ticket.Type.EPIC)
        started = epics.exclude(status=Ticket.Status.TODO)
        self.assertTrue(started.exists())
        for epic in started:
            self.assertTrue(epic.sprint.start_date <= TODAY <= epic.sprint.end_date, epic.title)
        # the stories already count the points
        self.assertFalse(epics.filter(estimate_points__isnull=False).exists())

    def test_only_done_tickets_have_a_done_in_version(self):
        seed()
        done = demo_tickets().filter(status=Ticket.Status.DONE)
        self.assertTrue(done.exists())
        active_version = Version.objects.get(is_current=True)
        self.assertFalse(done.exclude(completed_in_version=active_version).exists())
        self.assertFalse(
            demo_tickets()
            .exclude(status=Ticket.Status.DONE)
            .filter(completed_in_version__isnull=False)
            .exists()
        )

    def test_statuses_only_go_forward(self):
        seed()
        flow = list(Ticket.Status.values)
        for ticket in demo_tickets().filter(sprint_history__isnull=False).distinct():
            steps = [flow.index(h.status) for h in ticket.sprint_history.all()]
            self.assertEqual(steps, sorted(steps), ticket.title)
            self.assertLessEqual(steps[-1], flow.index(ticket.status), ticket.title)
        # a story is in progress as soon as one of its tasks has started
        for story in demo_tickets().filter(type=Ticket.Type.STORY, status=Ticket.Status.TODO):
            self.assertFalse(
                story.children.exclude(status=Ticket.Status.TODO).exists(), story.title
            )

    def test_stories_are_bigger_than_their_tasks(self):
        seed()
        for story in demo_tickets().filter(type=Ticket.Type.STORY):
            self.assertIsNotNone(story.estimate_points, story.title)
            tasks = [t.estimate_points for t in story.children.all()]
            self.assertTrue(all(tasks), story.title)
            self.assertGreaterEqual(story.estimate_points, sum(tasks), story.title)

    def test_running_it_again_creates_nothing_new(self):
        seed()
        tickets, users = demo_tickets().count(), get_user_model().objects.count()
        output = seed()
        self.assertIn("already there", output)
        self.assertEqual(demo_tickets().count(), tickets)
        self.assertEqual(get_user_model().objects.count(), users)

    def test_reset_recreates_only_the_example_data(self):
        po = get_user_model().objects.get(username="po")
        own_team = Team.objects.create(name="My own team")
        own_ticket = Ticket.objects.create(
            type=Ticket.Type.TASK, title="My own ticket", priority=1, created_by=po
        )
        seed()
        tickets = demo_tickets().count()
        output = seed("--reset")
        self.assertIn("Deleted the old example data.", output)
        self.assertEqual(demo_tickets().count(), tickets)
        self.assertTrue(Team.objects.filter(pk=own_team.pk).exists())
        self.assertTrue(Ticket.objects.filter(pk=own_ticket.pk).exists())
        self.assertTrue(get_user_model().objects.filter(username="po").exists())
        self.assertTrue(Sprint.objects.filter(name="Sprint 1").exists())
        self.assertEqual(Sprint.objects.count(), 6)

    def test_sprints_that_overlap_are_left_out(self):
        # someone has their own sprint with other dates around today
        Sprint.objects.create(name="Mine", start_date=date(2026, 12, 16), end_date=date(2026, 12, 29))
        seed()
        self.assertEqual(Sprint.objects.filter(start_date=date(2026, 12, 14)).count(), 0)
        self.assertEqual(close_ended_sprints(today=TODAY), 0)
        self.assert_backlog_not_started()
