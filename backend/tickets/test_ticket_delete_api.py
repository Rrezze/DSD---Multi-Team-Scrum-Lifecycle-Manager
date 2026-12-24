from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from teams.models import Team
from teams.test_sprint_fixtures import create_lifecycle_sprints
from versions.models import Version

from .models import Ticket


class TicketDeleteApiTests(APITestCase):
    def setUp(self):
        self.po = get_user_model().objects.get(username="po")
        self.client.credentials(HTTP_X_USER_ID=str(self.po.pk))
        # epic > story > task/bug, plus a second story and a ticket outside the epic
        self.epic = self.make_ticket("Epic", 1, type=Ticket.Type.EPIC)
        self.story = self.make_ticket("Story", 2, parent=self.epic)
        self.task = self.make_ticket("Task", 3, type=Ticket.Type.TASK, parent=self.story)
        self.bug = self.make_ticket(
            "Bug",
            4,
            type=Ticket.Type.BUG,
            parent=self.story,
            found_in=Version.objects.get(is_current=True),
        )
        self.other_story = self.make_ticket("Other story", 5, parent=self.epic)
        self.lonely = self.make_ticket("Lonely", 6)

    def make_ticket(self, title, priority, **kwargs):
        data = {"type": Ticket.Type.STORY, "title": title, "priority": priority,
                "created_by": self.po}
        data.update(kwargs)
        return Ticket.objects.create(**data)

    def delete(self, ticket_id):
        return self.client.delete(f"/api/tickets/{ticket_id}/")

    def titles(self):
        return [t["title"] for t in self.client.get("/api/tickets/?sprint=none").data]

    def test_delete_a_ticket(self):
        response = self.delete(self.lonely.pk)
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Ticket.objects.filter(pk=self.lonely.pk).exists())
        self.assertNotIn("Lonely", self.titles())

    def test_deleting_an_epic_deletes_all_its_children(self):
        response = self.delete(self.epic.pk)
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.titles(), ["Lonely"])
        self.assertEqual(Ticket.objects.count(), 1)

    def test_deleting_a_story_keeps_its_parent_and_siblings(self):
        response = self.delete(self.story.pk)
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.titles(), ["Epic", "Other story", "Lonely"])

    def test_unknown_ticket_returns_404(self):
        response = self.delete(9999)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(Ticket.objects.count(), 6)

    def test_backlog_reorder_and_new_tickets_still_work_after_delete(self):
        self.delete(self.story.pk)
        response = self.client.post(
            "/api/tickets/reorder/",
            {"ticket_id": self.lonely.pk, "target_ticket_id": self.epic.pk,
             "placement": "before"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.client.post("/api/tickets/", {"type": "TASK", "title": "New"}, format="json")
        self.assertEqual(self.titles(), ["Lonely", "Epic", "Other story", "New"])

    def test_ticket_in_a_sprint_can_be_deleted_and_the_team_stays(self):
        _, sprint, _ = create_lifecycle_sprints()
        team = Team.objects.create(name="Team A")
        ticket = self.make_ticket("In sprint", 1, sprint=sprint)
        ticket.teams.set([team])
        response = self.delete(ticket.pk)
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Ticket.objects.filter(pk=ticket.pk).exists())
        self.assertTrue(Team.objects.filter(pk=team.pk).exists())
