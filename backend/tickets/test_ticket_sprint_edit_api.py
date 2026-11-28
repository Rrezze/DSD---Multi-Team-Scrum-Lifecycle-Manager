from datetime import date, timedelta

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from sprints.models import Sprint
from teams.models import Team

from .models import Ticket


class TicketSprintEditApiTests(APITestCase):
    def setUp(self):
        self.po = get_user_model().objects.get(username="po")
        self.a = self.make_ticket("A", 1)
        self.b = self.make_ticket("B", 2)
        self.c = self.make_ticket("C", 3)
        today = date.today()
        self.sprint = Sprint.objects.create(
            name="Current", start_date=today - timedelta(days=3),
            end_date=today + timedelta(days=10),
        )
        self.old_sprint = Sprint.objects.create(
            name="Old", start_date=today - timedelta(days=30),
            end_date=today - timedelta(days=17),
        )
        self.team = Team.objects.create(name="Team A")

    def make_ticket(self, title, priority, **kwargs):
        return Ticket.objects.create(type=Ticket.Type.STORY, title=title,
                                     priority=priority, created_by=self.po, **kwargs)

    def patch(self, ticket, **data):
        return self.client.patch(f"/api/tickets/{ticket.pk}/", data, format="json")

    def backlog_titles(self):
        return [t["title"] for t in self.client.get("/api/tickets/").data]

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

    def test_back_to_backlog_goes_to_the_bottom(self):
        self.patch(self.a, sprint=self.sprint.pk)
        response = self.patch(self.a, sprint=None)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertIsNone(response.data["sprint"])
        self.assertEqual(self.backlog_titles(), ["B", "C", "A"])

    def test_reorder_still_works_after_moving_tickets(self):
        self.patch(self.a, sprint=self.sprint.pk)
        self.patch(self.a, sprint=None)
        response = self.client.post("/api/tickets/reorder/",
                                    {"ticket_ids": [self.a.pk, self.c.pk, self.b.pk]},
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
