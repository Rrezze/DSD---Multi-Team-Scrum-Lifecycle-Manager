from datetime import date

from rest_framework import serializers

from users.models import User
from sprints.models import Sprint

from .models import Team, TeamMembership


class TeamSerializer(serializers.ModelSerializer):
    # Only for POST, not stored on the team: the sprint the new team is
    # created in, and whether it's also added to the sprints after it.
    sprint = serializers.PrimaryKeyRelatedField(
        queryset=Sprint.objects.all(), write_only=True, required=False,
        help_text="POST: the sprint the team is created in.",
    )
    apply_to = serializers.ChoiceField(
        choices=["sprint", "following"], default="sprint", write_only=True,
        help_text="POST: sprint, only this sprint. following: this sprint "
                  "and the sprints after it.",
    )

    class Meta:
        model = Team
        fields = ["id", "name", "description", "is_active", "sprint", "apply_to"]
        # is_active only changes through DELETE
        read_only_fields = ["id", "is_active"]
        # Same limit as the Create and Edit Team forms.
        extra_kwargs = {"description": {"max_length": 1000}}

    def validate_sprint(self, value):
        # Past sprints keep their teams as they were (TEAM-5a).
        if value.end_date < date.today():
            raise serializers.ValidationError(
                "This sprint has already ended, so its teams can't be changed."
            )
        return value

    def update(self, instance, validated_data):
        # PATCH only changes the name or description, not the sprints.
        validated_data.pop("sprint", None)
        validated_data.pop("apply_to", None)
        return super().update(instance, validated_data)

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Team name cannot be empty.")
        # Deleted teams don't count, so their names can be used again.
        others = Team.objects.filter(is_active=True, name__iexact=value)
        if self.instance is not None:
            others = others.exclude(pk=self.instance.pk)
        if others.exists():
            raise serializers.ValidationError("A team with that name already exists.")
        return value

class TeamShortGetSerializer(serializers.ModelSerializer):
    class Meta:
        model = Team
        fields = ["id", "name"]
        read_only_fields = ["id", "name"]
    
class TeamMembershipSerializer(serializers.ModelSerializer):
    """The team a Developer is in for one sprint and their role in it (Developer
    or Scrum Master)."""

    # Not stored: tells the view whether a change is only for this sprint
    # or also for the following ones.
    apply_to = serializers.ChoiceField(
        choices=["sprint", "following"], default="sprint", write_only=True,
        help_text="sprint: only this sprint. following: this sprint and "
                  "the sprints after it.",
    )

    # Read-only, so the Teams page can show a Developer who was deleted
    # after the sprint: they aren't in /api/users/ anymore (TEAM-5a).
    user_name = serializers.SerializerMethodField()
    user_email = serializers.EmailField(source="user.email", read_only=True)
    user_is_active = serializers.BooleanField(source="user.is_active", read_only=True)

    class Meta:
        model = TeamMembership
        fields = [
            "id", "user", "team", "sprint", "role", "apply_to",
            "user_name", "user_email", "user_is_active",
        ]
        # The "one team per user per sprint" rule is checked in validate(),
        # with a clearer message than Django's default one.
        validators = []

    def get_user_name(self, membership):
        return membership.user.get_full_name() or membership.user.username
    
    def validate(self, attrs):
        # On PATCH only the changed fields are sent, so the others are taken
        # from the membership that is already saved.
        def current(field):
            return attrs.get(field, getattr(self.instance, field, None))

        user, team, sprint = current("user"), current("team"), current("sprint")

        if self.instance is not None:
            if user != self.instance.user:
                raise serializers.ValidationError(
                    {"user": "The user of a membership can't be changed. "
                             "Delete it and create a new one."}
                )
            if sprint != self.instance.sprint:
                raise serializers.ValidationError(
                    {"sprint": "The sprint of a membership can't be changed. "
                               "Delete it and create a new one."}
                )

        # Past sprints keep their teams as they were (TEAM-5a).
        if sprint.end_date < date.today():
            raise serializers.ValidationError(
                {"sprint": "This sprint has already ended, so its teams can't be changed."}
            )
        if not user.is_active:
            raise serializers.ValidationError({"user": "This user has been deleted."})
        if user.role != User.Role.DEVELOPER:
            raise serializers.ValidationError({"user": "Only Developers can be in a team."})
        if "team" in attrs and not team.is_active:
            raise serializers.ValidationError({"team": "This team has been deleted."})

        # A Developer can be in at most one team in a sprint (TEAM-4).
        others = TeamMembership.objects.filter(sprint=sprint, user=user)
        if self.instance is not None:
            others = others.exclude(pk=self.instance.pk)
        other = others.select_related("team").first()
        if other is not None:
            raise serializers.ValidationError(
                {"user": f'This user is already in team "{other.team.name}" in this sprint.'}
            )
        # One Scrum Master per team in a sprint (ROL-3). The role is
        # self-assigned by a Developer on the Teams page.
        if current("role") == TeamMembership.Role.SCRUM_MASTER:
            other_sm = (
                TeamMembership.objects.filter(
                    sprint=sprint, team=team, role=TeamMembership.Role.SCRUM_MASTER
                )
                .exclude(user=user)
                .select_related("user")
                .first()
            )
            if other_sm is not None:
                name = other_sm.user.get_full_name() or other_sm.user.username
                raise serializers.ValidationError(
                    {"role": f"{name} is already the Scrum Master of {team.name} in this sprint."}
                )
        return attrs


class TeamCapacitySerializer(serializers.Serializer):
    """Read-only: a team's capacity in one sprint (TEAM-7)."""

    team = serializers.IntegerField()
    team_name = serializers.CharField()
    capacity_points = serializers.IntegerField()
    calculated_capacity_points = serializers.IntegerField()
    refined_capacity_points = serializers.IntegerField(allow_null=True)


class TeamRunningSerializer(serializers.Serializer):
    """Read-only: a team's running tickets in one sprint (PB-27, S5-08)."""

    team = serializers.IntegerField()
    team_name = serializers.CharField()
    members = serializers.IntegerField()
    running_tickets = serializers.IntegerField()
    max_running_tickets = serializers.IntegerField()
    too_many_running = serializers.BooleanField()
    warning = serializers.CharField(allow_blank=True)


class RefinedCapacitySerializer(serializers.Serializer):
    """Body of PUT /teams/<id>/capacity/ (S4-18).

    refined_points: the new capacity, or null to go back to the calculated one.
    apply_to: only this sprint, or also the sprints after it.
    """

    sprint = serializers.PrimaryKeyRelatedField(queryset=Sprint.objects.all())
    refined_points = serializers.IntegerField(min_value=0, allow_null=True)
    apply_to = serializers.ChoiceField(
        choices=["sprint", "following"], default="sprint",
        help_text="sprint: only this sprint. following: this sprint and "
                  "the sprints after it.",
    )

class AddTeamToSprintSerializer(serializers.Serializer):
    """Body of POST /teams/<id>/sprints/ (S5-U5b).

    with_members: also add the members the team had in its last sprint
    before this one.
    """

    sprint = serializers.PrimaryKeyRelatedField(queryset=Sprint.objects.all())
    with_members = serializers.BooleanField(default=True)


class AddTeamToSprintResponseSerializer(serializers.Serializer):
    team = TeamSerializer()
    members_added = serializers.IntegerField()


class MemberAvailabilitySerializer(serializers.Serializer):
    """Read-only: how much of a sprint a Developer is available (TEAM-8)."""
    user = serializers.IntegerField()
    availability_percent = serializers.IntegerField()