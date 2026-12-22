from datetime import date, timedelta
from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework import status
from rest_framework.test import APITestCase

from sprints.models import Sprint
from teams.models import Team, TeamSprint

from .models import SprintHistory, Ticket
from .sprint_end import close_ended_sprints

URL = "/api/tickets/"

# Fixed dates far from the "Sprint 1" created by a migration (30/11 - 13/12/2026).
SPRINT_A = (date(2026, 10, 5), date(2026, 10, 18))
SPRINT_B = (date(2026, 10, 19), date(2026, 11, 1))
SPRINT_C = (date(2026, 11, 2), date(2026, 11, 15))
DURING_B = date(2026, 10, 20)
DURING_C = date(2026, 11, 5)
AFTER_ALL = date(2027, 6, 1)


class CloseEndedSprintsTests(APITestCase):
    def setUp(self):
        self.po = get_user_model().objects.get(username="po")
        self.sprint_a = Sprint.objects.create(name="A", start_date=SPRINT_A[0], end_date=SPRINT_A[1])
        self.sprint_b = Sprint.objects.create(name="B", start_date=SPRINT_B[0], end_date=SPRINT_B[1])
        self.sprint_c = Sprint.objects.create(name="C", start_date=SPRINT_C[0], end_date=SPRINT_C[1])
        self.team_a = Team.objects.create(name="Team A")
        self.team_b = Team.objects.create(name="Team B")
        # both teams are in every sprint unless a test says otherwise
        for sprint in (self.sprint_a, self.sprint_b, self.sprint_c):
            for team in (self.team_a, self.team_b):
                TeamSprint.objects.create(team=team, sprint=sprint)

        self.todo = self.make_ticket("todo", 1, self.sprint_a, Ticket.Status.TODO, [self.team_a])
        self.in_progress = self.make_ticket(
            "in progress", 2, self.sprint_a, Ticket.Status.IN_PROGRESS, [self.team_a, self.team_b]
        )
        self.done = self.make_ticket("done", 3, self.sprint_a, Ticket.Status.DONE, [self.team_a])

    def make_ticket(self, title, priority, sprint, ticket_status, teams=(),
                    ticket_type=Ticket.Type.TASK, parent=None):
        ticket = Ticket.objects.create(
            type=ticket_type, title=title, priority=priority, created_by=self.po,
            sprint=sprint, status=ticket_status, parent=parent,
        )
        ticket.teams.set(teams)
        return ticket

    def refresh(self):
        for ticket in (self.todo, self.in_progress, self.done):
            ticket.refresh_from_db()

    # --- moving the tickets -------------------------------------------------

    def test_unfinished_tickets_move_to_the_next_sprint(self):
        moved = close_ended_sprints(today=DURING_B)
        self.refresh()
        self.assertEqual(moved, 2)
        self.assertEqual(self.todo.sprint, self.sprint_b)
        self.assertEqual(self.in_progress.sprint, self.sprint_b)
        # only the sprint changes
        self.assertEqual(self.in_progress.status, Ticket.Status.IN_PROGRESS)
        self.assertEqual(set(self.in_progress.teams.all()), {self.team_a, self.team_b})

    def test_ticket_goes_to_the_backlog_when_none_of_its_teams_is_in_the_next_sprint(self):
        TeamSprint.objects.filter(sprint=self.sprint_b).delete()
        close_ended_sprints(today=DURING_B)
        self.refresh()
        self.assertIsNone(self.todo.sprint)
        self.assertIsNone(self.in_progress.sprint)
        # the history still says where they were and with which teams
        history = SprintHistory.objects.get(ticket=self.in_progress)
        self.assertEqual(history.sprint, self.sprint_a)
        self.assertEqual(set(history.teams.all()), {self.team_a, self.team_b})

    def test_one_of_its_teams_in_the_next_sprint_is_enough(self):
        TeamSprint.objects.filter(sprint=self.sprint_b, team=self.team_a).delete()
        close_ended_sprints(today=DURING_B)
        self.refresh()
        # only team A: gone from B, so back to the backlog
        self.assertIsNone(self.todo.sprint)
        # teams A and B: team B is still in sprint B
        self.assertEqual(self.in_progress.sprint, self.sprint_b)

    def test_ticket_without_teams_moves_to_the_next_sprint(self):
        no_team = self.make_ticket("no team", 4, self.sprint_a, Ticket.Status.TODO)
        TeamSprint.objects.filter(sprint=self.sprint_b).delete()
        close_ended_sprints(today=DURING_B)
        no_team.refresh_from_db()
        self.assertEqual(no_team.sprint, self.sprint_b)

    def test_done_tickets_stay_in_their_sprint(self):
        close_ended_sprints(today=DURING_B)
        self.refresh()
        self.assertEqual(self.done.sprint, self.sprint_a)
        self.assertFalse(SprintHistory.objects.filter(ticket=self.done).exists())

    def test_history_keeps_status_and_teams_at_the_end_of_the_sprint(self):
        close_ended_sprints(today=DURING_B)
        history = SprintHistory.objects.get(ticket=self.in_progress)
        self.assertEqual(history.sprint, self.sprint_a)
        self.assertEqual(history.status, Ticket.Status.IN_PROGRESS)
        self.assertEqual(set(history.teams.all()), {self.team_a, self.team_b})

    def test_sprints_that_have_not_ended_are_not_touched(self):
        in_b = self.make_ticket("in B", 4, self.sprint_b, Ticket.Status.TODO)
        close_ended_sprints(today=DURING_B)
        in_b.refresh_from_db()
        self.assertEqual(in_b.sprint, self.sprint_b)
        self.assertFalse(SprintHistory.objects.filter(sprint=self.sprint_b).exists())

    def test_skips_a_next_sprint_that_has_ended_too(self):
        close_ended_sprints(today=DURING_C)
        self.refresh()
        self.assertEqual(self.todo.sprint, self.sprint_c)

    def test_without_a_next_sprint_tickets_go_back_to_the_backlog(self):
        close_ended_sprints(today=AFTER_ALL)
        self.refresh()
        self.assertIsNone(self.todo.sprint)
        self.assertIsNone(self.in_progress.sprint)
        self.assertEqual(self.todo.priority, 1)

    def test_a_ticket_keeps_one_history_row_per_sprint_it_left(self):
        close_ended_sprints(today=DURING_B)
        close_ended_sprints(today=DURING_C)
        self.assertEqual(
            list(SprintHistory.objects.filter(ticket=self.todo).values_list("sprint__name", flat=True)),
            ["A", "B"],
        )

    # --- date boundaries ------------------------------------------------------

    def test_sprint_is_still_open_on_its_last_day(self):
        moved = close_ended_sprints(today=self.sprint_a.end_date)
        self.refresh()
        self.assertEqual(moved, 0)
        self.assertEqual(self.todo.sprint, self.sprint_a)
        self.assertFalse(SprintHistory.objects.exists())

    def test_sprint_closes_the_day_after_its_last_day(self):
        moved = close_ended_sprints(today=self.sprint_a.end_date + timedelta(days=1))
        self.refresh()
        self.assertEqual(moved, 2)
        self.assertEqual(self.todo.sprint, self.sprint_b)

    def test_next_sprint_on_its_last_day_still_takes_the_tickets(self):
        # sprint A ended long ago, B is on its last day: B is still the destination
        moved = close_ended_sprints(today=self.sprint_b.end_date)
        self.refresh()
        self.assertEqual(moved, 2)
        self.assertEqual(self.todo.sprint, self.sprint_b)
        self.assertEqual(self.in_progress.sprint, self.sprint_b)

    # --- statuses, backlog, parents and children ------------------------------

    def test_qa_tickets_move_and_keep_their_status(self):
        waiting = self.make_ticket(
            "waiting for qa", 4, self.sprint_a, Ticket.Status.WAITING_FOR_QA, [self.team_a]
        )
        in_qa = self.make_ticket("in qa", 5, self.sprint_a, Ticket.Status.IN_QA, [self.team_a])
        close_ended_sprints(today=DURING_B)
        for ticket, ticket_status in (
            (waiting, Ticket.Status.WAITING_FOR_QA),
            (in_qa, Ticket.Status.IN_QA),
        ):
            ticket.refresh_from_db()
            self.assertEqual(ticket.sprint, self.sprint_b)
            self.assertEqual(ticket.status, ticket_status)
            history = SprintHistory.objects.get(ticket=ticket)
            self.assertEqual(history.sprint, self.sprint_a)
            self.assertEqual(history.status, ticket_status)

    def test_backlog_tickets_are_not_touched(self):
        in_backlog = self.make_ticket("in backlog", 4, None, Ticket.Status.TODO, [self.team_a])
        moved = close_ended_sprints(today=DURING_B)
        in_backlog.refresh_from_db()
        # only the two unfinished tickets of sprint A
        self.assertEqual(moved, 2)
        self.assertIsNone(in_backlog.sprint)
        self.assertFalse(SprintHistory.objects.filter(ticket=in_backlog).exists())

    def test_unfinished_child_moves_even_if_its_parent_is_done(self):
        story = self.make_ticket(
            "done story", 4, self.sprint_a, Ticket.Status.DONE, [self.team_a],
            ticket_type=Ticket.Type.STORY,
        )
        task = self.make_ticket(
            "open task", 5, self.sprint_a, Ticket.Status.TODO, [self.team_a], parent=story
        )
        close_ended_sprints(today=DURING_B)
        story.refresh_from_db()
        task.refresh_from_db()
        self.assertEqual(story.sprint, self.sprint_a)
        self.assertEqual(task.sprint, self.sprint_b)
        self.assertEqual(task.parent, story)

    def test_unfinished_parent_moves_even_if_its_children_are_done(self):
        story = self.make_ticket(
            "open story", 4, self.sprint_a, Ticket.Status.IN_PROGRESS, [self.team_a],
            ticket_type=Ticket.Type.STORY,
        )
        task = self.make_ticket(
            "done task", 5, self.sprint_a, Ticket.Status.DONE, [self.team_a], parent=story
        )
        close_ended_sprints(today=DURING_B)
        story.refresh_from_db()
        task.refresh_from_db()
        self.assertEqual(story.sprint, self.sprint_b)
        self.assertEqual(task.sprint, self.sprint_a)
        self.assertEqual(task.parent, story)

    def test_running_it_again_does_nothing(self):
        close_ended_sprints(today=DURING_B)
        self.assertEqual(close_ended_sprints(today=DURING_B), 0)
        self.assertEqual(SprintHistory.objects.count(), 2)

    def test_command(self):
        out = StringIO()
        # a fixed "today", so the result doesn't depend on when the test runs
        with patch("tickets.sprint_end.timezone.localdate", return_value=DURING_B):
            call_command("close_ended_sprints", stdout=out)
        self.assertIn("Moved 2 unfinished ticket(s).", out.getvalue())
        self.refresh()
        self.assertEqual(self.todo.sprint, self.sprint_b)
        self.assertEqual(self.in_progress.sprint, self.sprint_b)

    # --- past sprint in GET /api/tickets/ -----------------------------------

    def past_sprint_tickets(self, query=""):
        response = self.client.get(f"{URL}?sprint={self.sprint_a.pk}{query}")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        return {ticket["title"]: ticket for ticket in response.data}

    def test_past_sprint_returns_the_moved_tickets_as_they_were(self):
        close_ended_sprints(today=DURING_B)
        # after the sprint the ticket moves on and changes in the next one
        self.in_progress.refresh_from_db()
        self.in_progress.status = Ticket.Status.DONE
        self.in_progress.save()
        self.in_progress.teams.set([self.team_b])

        tickets = self.past_sprint_tickets()
        self.assertEqual(set(tickets), {"todo", "in progress", "done"})
        moved = tickets["in progress"]
        self.assertEqual(moved["status"], "IN_PROGRESS")
        self.assertEqual(set(moved["teams"]), {self.team_a.pk, self.team_b.pk})
        self.assertEqual(moved["sprint"], self.sprint_a.pk)
        self.assertTrue(moved["from_history"])
        self.assertEqual(moved["moved_to_sprint"], self.sprint_b.pk)
        self.assertNotIn("from_history", tickets["done"])

    def test_past_sprint_team_filter_uses_the_teams_at_the_end(self):
        close_ended_sprints(today=DURING_B)
        self.todo.teams.set([self.team_b])
        self.assertIn("todo", self.past_sprint_tickets(f"&team={self.team_a.pk}"))
        self.assertNotIn("todo", self.past_sprint_tickets(f"&team={self.team_b.pk}"))

    def test_past_sprint_status_and_done_filters_use_the_saved_status(self):
        close_ended_sprints(today=DURING_B)
        self.assertEqual(set(self.past_sprint_tickets("&status=IN_PROGRESS")), {"in progress"})
        self.assertEqual(set(self.past_sprint_tickets("&done=true")), {"done"})
        self.assertEqual(set(self.past_sprint_tickets("&done=false")), {"todo", "in progress"})

    def test_moved_ticket_is_listed_once_in_its_new_sprint(self):
        close_ended_sprints(today=DURING_B)
        response = self.client.get(f"{URL}?sprint={self.sprint_b.pk}")
        titles = [ticket["title"] for ticket in response.data]
        self.assertEqual(sorted(titles), ["in progress", "todo"])

    def test_tickets_say_how_many_sprints_they_were_carried_over(self):
        close_ended_sprints(today=DURING_B)
        close_ended_sprints(today=DURING_C)
        response = self.client.get(f"{URL}?sprint={self.sprint_c.pk}")
        counts = {ticket["title"]: ticket["carried_over_count"] for ticket in response.data}
        self.assertEqual(counts, {"todo": 2, "in progress": 2})
        # the ticket detail has it too
        self.assertEqual(self.client.get(f"{URL}{self.todo.pk}/").data["carried_over_count"], 2)
        self.assertEqual(self.client.get(f"{URL}{self.done.pk}/").data["carried_over_count"], 0)

    def test_sprint_shows_how_many_tickets_were_unfinished(self):
        close_ended_sprints(today=DURING_B)
        response = self.client.get(f"/api/sprints/{self.sprint_a.pk}/")
        self.assertEqual(response.data["unfinished_count"], 2)
        response = self.client.get(f"/api/sprints/{self.sprint_b.pk}/")
        self.assertEqual(response.data["unfinished_count"], 0)
