from datetime import date

from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework import status
from rest_framework.test import APITestCase

from sprints.models import Sprint
from versions.models import Version

from .models import Ticket


class TicketDetailApiTests(APITestCase):
    def setUp(self):
        self.current_version = Version.objects.get(is_default=True)
        self.current_version.start_date = date(2020, 1, 1)
        self.current_version.end_date = self.current_version.start_date
        self.current_version.save(update_fields=["start_date", "end_date"])
        self.po = get_user_model().objects.get(username="po")
        self.epic = self.make_ticket("Epic", 1, type=Ticket.Type.EPIC)
        self.story = self.make_ticket("Story", 2, parent=self.epic)

    def make_ticket(self, title, priority, **kwargs):
        data = {"type": Ticket.Type.STORY, "title": title, "priority": priority,
                "created_by": self.po}
        data.update(kwargs)
        return Ticket.objects.create(**data)

    def url(self, ticket_id):
        return f"/api/tickets/{ticket_id}/"

    def patch(self, ticket, **data):
        return self.client.patch(self.url(ticket.pk), data, format="json")

    # --- view ---

    def test_get_one_ticket(self):
        response = self.client.get(self.url(self.story.pk))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["title"], "Story")
        self.assertEqual(response.data["parent"], self.epic.pk)
        self.assertEqual(response.data["status"], "TODO")

    def test_ticket_has_the_names_of_its_creator_and_versions(self):
        bug = self.make_ticket(
            "Bug", 3, type=Ticket.Type.BUG, status=Ticket.Status.DONE,
            found_in=self.current_version, completed_in_version=self.current_version,
        )
        data = self.client.get(self.url(bug.pk)).data
        self.assertEqual(data["created_by_name"], str(self.po))
        self.assertEqual(data["found_in_name"], self.current_version.name)
        self.assertEqual(data["completed_in_version_name"], self.current_version.name)

        data = self.client.get(self.url(self.story.pk)).data
        self.assertIsNone(data["found_in_name"])
        self.assertIsNone(data["completed_in_version_name"])

    def test_ticket_has_the_names_of_its_parent_and_assignees(self):
        dev = get_user_model().objects.create(
            username="ana", first_name="Ana", last_name="Horvat", role="DEVELOPER"
        )
        self.story.assignees.add(dev)
        data = self.client.get(self.url(self.story.pk)).data
        self.assertEqual(data["parent_title"], "Epic")
        self.assertEqual(data["parent_type"], "EPIC")
        self.assertEqual(data["assignee_names"], ["Ana Horvat"])

        data = self.client.get(self.url(self.epic.pk)).data
        self.assertIsNone(data["parent_title"])
        self.assertIsNone(data["parent_type"])
        self.assertEqual(data["assignee_names"], [])

    def test_the_list_loads_the_parents_in_one_query(self):
        url = "/api/tickets/"
        with CaptureQueriesContext(connection) as few:
            self.client.get(url)
        for number in range(3, 8):
            epic = self.make_ticket(f"Epic {number}", number * 2, type=Ticket.Type.EPIC)
            self.make_ticket(f"Story {number}", number * 2 + 1, parent=epic)
        with self.assertNumQueries(len(few)):
            self.client.get(url)

    def test_ticket_in_a_sprint_can_be_viewed(self):
        sprint = Sprint.objects.create(name="Sprint 1", start_date="2026-11-02",
                                       end_date="2026-11-15")
        task = self.make_ticket("In sprint", 1, type=Ticket.Type.TASK, sprint=sprint)
        response = self.client.get(self.url(task.pk))
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_unknown_ticket_returns_404(self):
        response = self.client.get(self.url(9999))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        response = self.client.patch(self.url(9999), {"title": "x"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    # --- edit ---

    def test_edit_title_description_and_estimate(self):
        response = self.patch(self.story, title="New title", description="More info",
                              estimate_points=5)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.story.refresh_from_db()
        self.assertEqual(self.story.title, "New title")
        self.assertEqual(self.story.description, "More info")
        self.assertEqual(self.story.estimate_points, 5)
        self.assertEqual(self.story.parent, self.epic)

    def test_estimate_must_be_a_positive_whole_number(self):
        self.patch(self.story, estimate_points=5)
        for value in (0, -1, 1.5, "abc", ""):
            with self.subTest(value=value):
                response = self.patch(self.story, estimate_points=value)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn("estimate_points", response.data)
        self.story.refresh_from_db()
        self.assertEqual(self.story.estimate_points, 5)

    def test_estimate_can_be_removed(self):
        self.patch(self.story, estimate_points=5)
        response = self.patch(self.story, estimate_points=None)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.story.refresh_from_db()
        self.assertIsNone(self.story.estimate_points)

    def test_ticket_with_an_old_estimate_of_0_can_still_be_moved(self):
        # 0 was allowed before, so such tickets can already be in the database
        Ticket.objects.filter(pk=self.story.pk).update(estimate_points=0)
        response = self.patch(self.story, status="IN_PROGRESS")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

    def test_title_cannot_be_empty(self):
        response = self.patch(self.story, title="")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("title", response.data)

    def test_bug_found_in_can_be_changed_and_is_returned(self):
        selected = Version.objects.create(
            name="Bug release",
            start_date=date(2020, 1, 2),
            end_date=date(2020, 1, 3),
        )
        bug = self.make_ticket(
            "Bug",
            3,
            type=Ticket.Type.BUG,
            parent=self.story,
            found_in=self.current_version,
        )

        response = self.patch(bug, found_in=selected.pk)

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["found_in"], selected.pk)
        bug.refresh_from_db()
        self.assertEqual(bug.found_in, selected)

    def test_changing_a_bug_to_non_bug_clears_found_in(self):
        bug = self.make_ticket(
            "Bug",
            3,
            type=Ticket.Type.BUG,
            parent=self.story,
            found_in=self.current_version,
        )

        response = self.patch(bug, type=Ticket.Type.TASK)

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertIsNone(response.data["found_in"])
        bug.refresh_from_db()
        self.assertIsNone(bug.found_in)

    def test_changing_a_non_bug_to_bug_defaults_found_in_to_active_version(self):
        response = self.patch(self.story, type=Ticket.Type.BUG)

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["found_in"], self.current_version.pk)
        self.story.refresh_from_db()
        self.assertEqual(self.story.found_in, self.current_version)

    def test_change_status(self):
        response = self.patch(self.story, status="IN_PROGRESS")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.story.refresh_from_db()
        self.assertEqual(self.story.status, Ticket.Status.IN_PROGRESS)

    def test_completing_ticket_records_current_version(self):
        response = self.patch(self.story, status="DONE")

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(
            response.data["completed_in_version"], self.current_version.pk
        )
        self.story.refresh_from_db()
        self.assertEqual(self.story.completed_in_version, self.current_version)

    def test_recompletion_records_the_new_current_version(self):
        first = self.current_version
        second = Version.objects.create(
            name="2.0.0",
            start_date="2026-02-01",
        )
        self.patch(self.story, status="DONE")
        self.story.refresh_from_db()
        self.assertEqual(self.story.completed_in_version, first)

        switch = self.client.patch(
            f"/api/versions/{second.pk}/",
            {"is_current": True},
            format="json",
        )
        self.assertEqual(switch.status_code, status.HTTP_200_OK, switch.data)
        reopened = self.patch(self.story, status="IN_PROGRESS")
        self.assertEqual(reopened.status_code, status.HTTP_200_OK, reopened.data)
        self.assertIsNone(reopened.data["completed_in_version"])
        self.story.refresh_from_db()
        self.assertIsNone(self.story.completed_in_version)

        response = self.patch(self.story, status="DONE")

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.story.refresh_from_db()
        self.assertEqual(self.story.completed_in_version, second)

    def test_completed_version_is_read_only(self):
        version = Version.objects.create(
            name="1.0.0",
            start_date="2026-01-01",
        )

        response = self.patch(
            self.story,
            status="DONE",
            completed_in_version=version.pk,
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(
            response.data["completed_in_version"], self.current_version.pk
        )
        self.assertNotEqual(response.data["completed_in_version"], version.pk)

    def test_version_used_by_ticket_cannot_be_deleted_with_clear_message(self):
        version = Version.objects.create(
            name="Used release",
            start_date="2021-01-01",
            end_date="2021-01-01",
        )
        self.story.status = Ticket.Status.DONE
        self.story.completed_in_version = version
        self.story.save(update_fields=["status", "completed_in_version"])

        response = self.client.delete(f"/api/versions/{version.pk}/")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data["detail"],
            "This version is used by a ticket and can't be deleted.",
        )
        self.assertTrue(Version.objects.filter(pk=version.pk).exists())

    def test_unknown_status_is_rejected(self):
        response = self.patch(self.story, status="FINISHED")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("status", response.data)

    def test_read_only_fields_are_ignored(self):
        response = self.patch(self.story, priority=99, created_by=None, title="Still ok")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.story.refresh_from_db()
        self.assertEqual(self.story.priority, 2)
        self.assertEqual(self.story.created_by, self.po)

    def test_put_is_not_allowed(self):
        response = self.client.put(self.url(self.story.pk), {"type": "STORY", "title": "x"},
                                   format="json")
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    # --- hierarchy rules on edit ---

    def test_move_task_from_story_to_epic(self):
        task = self.make_ticket("Task", 3, type=Ticket.Type.TASK, parent=self.story)
        response = self.patch(task, parent=self.epic.pk)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        task.refresh_from_db()
        self.assertEqual(task.parent, self.epic)

    def test_parent_can_be_removed(self):
        response = self.patch(self.story, parent=None)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.story.refresh_from_db()
        self.assertIsNone(self.story.parent)

    def test_story_cannot_be_moved_under_a_story(self):
        other_story = self.make_ticket("Other story", 3)
        response = self.patch(self.story, parent=other_story.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("parent", response.data)

    def test_type_change_is_checked_against_current_parent(self):
        # the story stays under the epic, so it cannot become an epic
        response = self.patch(self.story, type="EPIC")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("parent", response.data)

    def test_ticket_cannot_be_its_own_parent(self):
        response = self.patch(self.epic, type="STORY", parent=self.epic.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("parent", response.data)

    def test_type_change_cannot_break_children(self):
        # the epic has a story under it, and a story can only be under an epic
        response = self.patch(self.epic, type="STORY")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("type", response.data)
        self.epic.refresh_from_db()
        self.assertEqual(self.epic.type, Ticket.Type.EPIC)

    def test_type_change_that_keeps_children_valid_is_allowed(self):
        task = self.make_ticket("Task", 3, type=Ticket.Type.TASK, parent=self.story)
        # tasks can be under an epic too, so the story can become an epic
        # once it no longer has a parent
        response = self.patch(self.story, type="EPIC", parent=None)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        task.refresh_from_db()
        self.assertEqual(task.parent.type, Ticket.Type.EPIC)
