from datetime import date

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from sprints.models import Sprint
from teams.models import Team, TeamSprint
from teams.test_sprint_fixtures import create_lifecycle_sprints

from .models import Ticket


class TicketSprintEditApiTests(APITestCase):
    def setUp(self):
        self.po = get_user_model().objects.get(username="po")
        self.a = self.make_ticket("A", 1)
        self.b = self.make_ticket("B", 2)
        self.c = self.make_ticket("C", 3)
        # Sprints can't overlap, so the helper picks dates around the fixed sprint.
        self.old_sprint, self.sprint, _ = create_lifecycle_sprints()
        self.team = Team.objects.create(name="Team A")
        TeamSprint.objects.create(team=self.team, sprint=self.sprint)

    def make_ticket(self, title, priority, **kwargs):
        return Ticket.objects.create(type=Ticket.Type.STORY, title=title,
                                     priority=priority, created_by=self.po, **kwargs)

    def patch(self, ticket, **data):
        return self.client.patch(f"/api/tickets/{ticket.pk}/", data, format="json")

    def backlog_titles(self):
        return [t["title"] for t in self.client.get("/api/tickets/?sprint=none").data]

    def test_move_ticket_into_a_sprint(self):
        response = self.patch(self.b, sprint=self.sprint.pk)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["sprint"], self.sprint.pk)
        self.assertEqual(self.backlog_titles(), ["A", "C"])

    def test_move_into_sprint_and_team_at_once(self):
        response = self.patch(self.a, sprint=self.sprint.pk, teams=[self.team.pk])
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.a.refresh_from_db()
        self.assertEqual(self.a.sprint, self.sprint)
        self.assertEqual(list(self.a.teams.all()), [self.team])

    def test_back_to_backlog_keeps_its_position(self):
        self.patch(self.b, sprint=self.sprint.pk)
        response = self.patch(self.b, sprint=None)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertIsNone(response.data["sprint"])
        self.assertEqual(response.data["priority"], 2)
        self.assertEqual(self.backlog_titles(), ["A", "B", "C"])

    def test_all_tickets_keep_their_order_when_returned_randomly(self):
        tickets = [
            self.a,
            self.b,
            self.c,
            self.make_ticket("D", 4),
            self.make_ticket("E", 5),
            self.make_ticket("F", 6),
        ]
        self.make_ticket("Other sprint A", 1, sprint=self.old_sprint)
        self.make_ticket("Other sprint B", 2, sprint=self.old_sprint)

        for ticket in tickets:
            response = self.patch(ticket, sprint=self.sprint.pk)
            self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

        return_order = [tickets[index] for index in (3, 0, 5, 1, 4, 2)]
        for ticket in return_order:
            response = self.patch(ticket, sprint=None)
            self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
            self.assertEqual(response.data["priority"], ticket.priority)

        self.assertEqual(self.backlog_titles(), ["A", "B", "C", "D", "E", "F"])

    def test_reorder_still_works_after_moving_tickets(self):
        self.patch(self.a, sprint=self.sprint.pk)
        self.patch(self.a, sprint=None)
        response = self.client.post("/api/tickets/reorder/",
                                    {"ticket_id": self.b.pk,
                                     "target_ticket_id": self.c.pk,
                                     "placement": "after"},
                                    format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(self.backlog_titles(), ["A", "C", "B"])

    def test_unknown_sprint_is_rejected(self):
        response = self.patch(self.a, sprint=9999)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("sprint", response.data)

    def test_sprint_that_has_ended_is_rejected(self):
        response = self.patch(self.a, sprint=self.old_sprint.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["sprint"], ["This sprint has already ended."])
        self.a.refresh_from_db()
        self.assertIsNone(self.a.sprint)

    def test_ticket_can_stay_in_a_sprint_that_has_ended(self):
        ticket = self.make_ticket("Old work", 1, sprint=self.old_sprint)
        response = self.patch(ticket, sprint=self.old_sprint.pk, status="DONE")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

    def assert_cannot_leave_ended_sprint(self, destination):
        ticket = self.make_ticket("Old work", 4, sprint=self.old_sprint, status="DONE")
        response = self.patch(ticket, sprint=destination)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data["sprint"],
            ["This ticket's sprint has finished, so it can't be moved."],
        )
        ticket.refresh_from_db()
        self.assertEqual(ticket.sprint, self.old_sprint)

    def test_ticket_in_an_ended_sprint_cannot_go_back_to_the_backlog(self):
        self.assert_cannot_leave_ended_sprint(None)

    def test_ticket_in_an_ended_sprint_cannot_move_to_another_sprint(self):
        self.assert_cannot_leave_ended_sprint(self.sprint.pk)

    def test_ticket_in_an_ended_sprint_can_still_be_edited(self):
        ticket = self.make_ticket("Old work", 4, sprint=self.old_sprint, status="DONE")
        response = self.patch(ticket, title="New title")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        ticket.refresh_from_db()
        self.assertEqual(ticket.title, "New title")
        self.assertEqual(ticket.sprint, self.old_sprint)

    def test_ticket_can_leave_a_sprint_on_its_last_day(self):
        # a sprint is active until its end date, that day included (BR-11)
        Sprint.objects.filter(pk=self.sprint.pk).update(end_date=date.today())
        ticket = self.make_ticket("Last day", 4, sprint=self.sprint)
        response = self.patch(ticket, sprint=None)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        ticket.refresh_from_db()
        self.assertIsNone(ticket.sprint)
