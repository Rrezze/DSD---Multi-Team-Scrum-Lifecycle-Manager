from datetime import timedelta

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from sprints.models import Sprint
from versions.models import Version

from .models import Ticket

URL = "/api/tickets/"


class CreateTicketApiTests(APITestCase):
    def setUp(self):
        self.po = get_user_model().objects.get(username="po")
        self.client.credentials(HTTP_X_USER_ID=str(self.po.pk))

    def post(self, **data):
        payload = {"type": "STORY", "title": "A ticket"}
        payload.update(data)
        return self.client.post(URL, payload, format="json")

    def make_ticket(self, **kwargs):
        data = {"type": Ticket.Type.STORY, "title": "Existing", "priority": 1, "created_by": self.po}
        data.update(kwargs)
        return Ticket.objects.create(**data)

    def test_create_story_with_defaults(self):
        response = self.post(title="Login page", description="As a user...", estimate_points=3)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        ticket = Ticket.objects.get(pk=response.data["id"])
        self.assertEqual(ticket.title, "Login page")
        self.assertEqual(ticket.estimate_points, 3)
        self.assertEqual(ticket.status, Ticket.Status.TODO)
        self.assertEqual(ticket.priority, 1)
        self.assertEqual(ticket.created_by, self.po)
        self.assertIsNone(ticket.sprint)
        self.assertFalse(ticket.assignees.exists())
        self.assertFalse(ticket.teams.exists())

    def test_create_ticket_records_user_from_identity_header(self):
        creator = get_user_model().objects.create_user(username="ana", password="password")
        self.client.credentials(HTTP_X_USER_ID=str(creator.pk))

        response = self.client.post(
            URL,
            {"type": "STORY", "title": "A ticket"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        ticket = Ticket.objects.get(pk=response.data["id"])
        self.assertEqual(ticket.created_by, creator)

    def test_create_ticket_rejects_invalid_identity_header(self):
        self.client.credentials(HTTP_X_USER_ID="not-a-user-id")

        response = self.client.post(
            URL,
            {"type": "STORY", "title": "A ticket"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("X-User-Id", response.data)

    def test_create_ticket_requires_identity_header(self):
        self.client.credentials()

        response = self.post()

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("X-User-Id", response.data)

    def test_identity_header_is_in_the_api_docs(self):
        response = self.client.get("/api/schema/?format=json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        post = response.json()["paths"][URL]["post"]
        header = next(p for p in post["parameters"] if p["name"] == "X-User-Id")
        self.assertEqual(header["in"], "header")
        self.assertTrue(header["required"])

    def test_new_ticket_goes_to_bottom_of_backlog(self):
        self.post(title="First")
        response = self.post(title="Second")
        self.assertEqual(response.data["priority"], 2)

    def test_new_ticket_priority_follows_tickets_in_a_sprint(self):
        sprint = Sprint.objects.create(name="Sprint 1", start_date="2026-11-02", end_date="2026-11-15")
        self.make_ticket(priority=7, sprint=sprint)
        response = self.post()
        self.assertEqual(response.data["priority"], 8)

    def test_new_ticket_keeps_its_place_after_an_empty_backlog(self):
        sprint = Sprint.objects.create(name="Sprint 1", start_date="2026-11-02", end_date="2026-11-15")
        for priority in range(1, 4):
            self.make_ticket(priority=priority, sprint=sprint)

        response = self.post()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["priority"], 4)

    def test_title_is_required(self):
        response = self.post(title="")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("title", response.data)

    def test_unknown_type_is_rejected(self):
        response = self.post(type="FEATURE")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("type", response.data)

    def test_estimate_must_be_a_positive_whole_number(self):
        for value in (0, -1, 1.5, "abc", ""):
            with self.subTest(value=value):
                response = self.post(estimate_points=value)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn("estimate_points", response.data)
        self.assertFalse(Ticket.objects.exists())

    def test_estimate_is_optional(self):
        response = self.post(estimate_points=None)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertIsNone(response.data["estimate_points"])

    def test_epic_cannot_have_parent(self):
        epic = self.make_ticket(type=Ticket.Type.EPIC)
        response = self.post(type="EPIC", parent=epic.id)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("parent", response.data)

    def test_story_parent_must_be_epic(self):
        task = self.make_ticket(type=Ticket.Type.TASK)
        response = self.post(type="STORY", parent=task.id)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("parent", response.data)

    def test_story_under_epic_is_allowed(self):
        epic = self.make_ticket(type=Ticket.Type.EPIC)
        response = self.post(type="STORY", parent=epic.id)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["parent"], epic.id)

    def test_task_and_bug_under_story_are_allowed(self):
        story = self.make_ticket(type=Ticket.Type.STORY)
        for ticket_type in ("TASK", "BUG"):
            response = self.post(type=ticket_type, parent=story.id)
            self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
            if ticket_type == "BUG":
                self.assertEqual(
                    response.data["found_in"],
                    Version.objects.get(is_current=True).pk,
                )

    def test_bug_can_be_created_with_a_selected_found_in_version(self):
        active = Version.objects.get(is_current=True)
        selected = Version.objects.create(
            name="Earlier release",
            start_date=active.start_date - timedelta(days=2),
            end_date=active.start_date - timedelta(days=1),
        )

        response = self.post(type="BUG", found_in=selected.pk)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["found_in"], selected.pk)
        self.assertEqual(
            Ticket.objects.get(pk=response.data["id"]).found_in,
            selected,
        )

    def test_non_bug_cannot_be_assigned_a_found_in_version(self):
        active = Version.objects.get(is_current=True)

        response = self.post(type="STORY", found_in=active.pk)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("found_in", response.data)

    def test_read_only_fields_are_ignored(self):
        response = self.post(priority=99, status="DONE", assignees=[self.po.pk])
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["priority"], 1)
        self.assertEqual(response.data["status"], "TODO")
        self.assertEqual(response.data["assignees"], [])
        self.assertEqual(response.data["teams"], [])
