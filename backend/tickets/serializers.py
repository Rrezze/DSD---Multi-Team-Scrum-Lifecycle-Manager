from datetime import date

from rest_framework import serializers

from teams.models import Team
from teams.serializers import TeamRunningSerializer
from users.models import User
from versions.models import Version

from .models import Ticket

# Which ticket types each type may have as its parent (epic -> story -> task/bug).
ALLOWED_PARENT_TYPES = {
    Ticket.Type.EPIC: set(),
    Ticket.Type.STORY: {Ticket.Type.EPIC},
    Ticket.Type.TASK: {Ticket.Type.STORY, Ticket.Type.EPIC},
    Ticket.Type.BUG: {Ticket.Type.STORY, Ticket.Type.EPIC},
}


class TicketSerializer(serializers.ModelSerializer):
    """Ticket as sent to and returned by the API.

    Bug tickets may specify the version they were found in; if omitted, the
    active product version is used. Workflow fields are set by the backend.
    """

    # in how many ended sprints the ticket was left unfinished (S5-01)
    carried_over_count = serializers.SerializerMethodField()
    found_in = serializers.PrimaryKeyRelatedField(
        queryset=Version.objects.all(),
        required=False,
        allow_null=True,
    )

    # names shown in View Ticket, so it doesn't have to load them separately
    created_by_name = serializers.CharField(source="created_by", read_only=True)
    found_in_name = serializers.CharField(source="found_in", read_only=True, allow_null=True)
    completed_in_version_name = serializers.CharField(
        source="completed_in_version", read_only=True, allow_null=True
    )
    assignee_names = serializers.StringRelatedField(
        source="assignees", many=True, read_only=True
    )
    parent_title = serializers.CharField(source="parent.title", read_only=True, allow_null=True)
    parent_type = serializers.CharField(source="parent.type", read_only=True, allow_null=True)

    class Meta:
        model = Ticket
        fields = [
            "id",
            "type",
            "title",
            "description",
            "estimate_points",
            "parent",
            "parent_title",
            "parent_type",
            "priority",
            "priority_level",
            "status",
            "sprint",
            "assignees",
            "assignee_names",
            "teams",
            "completed_in_version",
            "completed_in_version_name",
            "found_in",
            "found_in_name",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
            "carried_over_count",
        ]
        read_only_fields = [
            "id",
            "priority",
            "status",
            "sprint",
            "assignees",
            "teams",
            "completed_in_version",
            "created_by",
            "created_at",
            "updated_at",
        ]
        extra_kwargs = {"estimate_points": {"min_value": 1}}

    def get_carried_over_count(self, ticket):
        # the list view counts it in the query, other views ask for it here
        count = getattr(ticket, "carried_over_count", None)
        return count if count is not None else ticket.sprint_history.count()

    def validate(self, attrs):
        # On edit (PATCH) only the changed fields are sent, so missing ones
        # come from the ticket that is being edited.
        ticket = self.instance
        ticket_type = attrs.get("type", ticket.type if ticket else None)
        parent = attrs["parent"] if "parent" in attrs else (ticket.parent if ticket else None)
        found_in = attrs.get("found_in", ticket.found_in if ticket else None)

        if ticket_type == Ticket.Type.BUG:
            if found_in is None:
                found_in = Version.objects.filter(is_current=True).first()
                if found_in is None:
                    raise serializers.ValidationError(
                        {"found_in": "No active product version is available."}
                    )
                attrs["found_in"] = found_in
        elif found_in is not None:
            if "found_in" in attrs:
                raise serializers.ValidationError(
                    {"found_in": "Only bug tickets can have a found-in version."}
                )
            attrs["found_in"] = None

        if parent is not None:
            if ticket is not None and parent.pk == ticket.pk:
                raise serializers.ValidationError({"parent": "A ticket cannot be its own parent."})
            allowed = ALLOWED_PARENT_TYPES[ticket_type]
            if not allowed:
                raise serializers.ValidationError({"parent": "An epic cannot have a parent."})
            if parent.type not in allowed:
                names = " or ".join(sorted(t.lower() for t in allowed))
                raise serializers.ValidationError(
                    {"parent": f"A {ticket_type.lower()} can only belong to a {names}."}
                )

        # Changing the type must not break the tickets that are under this one.
        if ticket is not None and "type" in attrs:
            for child in ticket.children.all():
                if ticket_type not in ALLOWED_PARENT_TYPES[child.type]:
                    raise serializers.ValidationError(
                        {"type": f"This ticket has a {child.type.lower()} under it, "
                                 f"so it cannot become a {ticket_type.lower()}."}
                    )
        return attrs


class TicketUpdateSerializer(TicketSerializer):
    """Used for editing a ticket. Same as TicketSerializer, but status,
    sprint, teams and assignees can be changed too (e.g. moving the ticket on
    the team board, moving it into a sprint, sharing it with another team or
    assigning it to Developers). Priority is only changed by reordering the
    backlog."""

    class Meta(TicketSerializer.Meta):
        read_only_fields = [
            f for f in TicketSerializer.Meta.read_only_fields
            if f not in ("status", "sprint", "teams", "assignees")
        ]

    def validate(self, attrs):
        """In a sprint, a ticket has teams of that sprint (BR-14) and Developers
        of those teams (UC-12). Only what this change adds has to respect it: a
        ticket can already have others, e.g. after a Developer changed team.
        Moving the ticket or changing its teams removes what doesn't fit."""
        attrs = super().validate(attrs)
        ticket = self.instance
        if not {"sprint", "teams", "assignees"} & attrs.keys():
            return attrs
        sprint = attrs.get("sprint", ticket.sprint)
        if sprint is None:  # any team can be picked in the product backlog
            return attrs

        current_teams = set(ticket.teams.all())
        teams = set(attrs.get("teams", current_teams))
        sprint_teams = set(Team.objects.filter(team_sprints__sprint=sprint))
        for team in teams - current_teams - sprint_teams:
            raise serializers.ValidationError(
                {"teams": [f'Team "{team.name}" is not in {sprint.name}.']}
            )
        if sprint != ticket.sprint and teams - sprint_teams:
            teams &= sprint_teams
            attrs["teams"] = list(teams)

        current_assignees = set(ticket.assignees.all())
        assignees = set(attrs.get("assignees", current_assignees))
        eligible = set(
            User.objects.filter(
                is_active=True,
                role=User.Role.DEVELOPER,
                team_memberships__sprint=sprint,
                team_memberships__team__in=teams,
            )
        )
        for user in assignees - current_assignees - eligible:
            raise serializers.ValidationError(
                {"assignees": [f'"{user.username}" is not in a team of this ticket.']}
            )
        if (sprint != ticket.sprint or teams != current_teams) and assignees - eligible:
            attrs["assignees"] = list(assignees & eligible)
        return attrs

    def validate_sprint(self, sprint):
        # null puts the ticket back in the product backlog. A finished sprint
        # can't be changed (BR-11): no ticket can be moved into it or out of it,
        # but a ticket can stay in one.
        current = self.instance.sprint if self.instance else None
        if sprint == current:
            return sprint
        today = date.today()
        if current is not None and current.end_date < today:
            raise serializers.ValidationError(
                "This ticket's sprint has finished, so it can't be moved."
            )
        if sprint is not None and sprint.end_date < today:
            raise serializers.ValidationError("This sprint has already ended.")
        return sprint

    def validate_teams(self, teams):
        # An empty list means the ticket goes back to the shared pool.
        # A deactivated team can't be added, but a ticket can keep one it
        # already has.
        current = set(self.instance.teams.values_list("pk", flat=True)) if self.instance else set()
        for team in teams:
            if not team.is_active and team.pk not in current:
                raise serializers.ValidationError(f'Team "{team.name}" is not active.')
        return teams

    def validate_assignees(self, users):
        # An empty list removes everyone. Only active Developers can be
        # added, but a ticket can keep someone it already has.
        current = (
            set(self.instance.assignees.values_list("pk", flat=True)) if self.instance else set()
        )
        for user in users:
            if user.pk in current:
                continue
            if not user.is_active or user.role != User.Role.DEVELOPER:
                raise serializers.ValidationError(f'"{user.username}" is not an active Developer.')
        return users


class ReorderBacklogSerializer(serializers.Serializer):
    """Move one Product Backlog ticket relative to another."""

    ticket_id = serializers.IntegerField(min_value=1)
    target_ticket_id = serializers.IntegerField(min_value=1)
    placement = serializers.ChoiceField(choices=("before", "after"))

    def validate(self, attrs):
        if attrs["ticket_id"] == attrs["target_ticket_id"]:
            raise serializers.ValidationError(
                {"target_ticket_id": "Choose a different ticket as the target."}
            )
        return attrs


class TicketPatchResponseSerializer(TicketUpdateSerializer):
    """Only for the API docs: what PATCH /tickets/<id>/ returns. The edited
    ticket plus running_warnings, a warning for each team of the ticket that
    now has too many tickets In Progress or In QA (PB-27). Empty unless the
    status, sprint or teams changed."""

    running_warnings = TeamRunningSerializer(many=True, read_only=True)

    class Meta(TicketUpdateSerializer.Meta):
        fields = TicketUpdateSerializer.Meta.fields + ["running_warnings"]
