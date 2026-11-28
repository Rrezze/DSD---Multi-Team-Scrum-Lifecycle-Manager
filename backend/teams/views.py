from datetime import date

from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from sprints.models import Sprint

from .capacity import team_capacity_points
from .models import Team, TeamMembership
from .serializers import (
    TeamCapacitySerializer,
    TeamMembershipSerializer,
    TeamSerializer,
)


@extend_schema_view(
    get=extend_schema(
        parameters=[
            OpenApiParameter(
                "active", OpenApiTypes.BOOL,
                description="true: only active teams, false: only deleted teams. "
                            "Without it, all teams.",
            ),
        ]
    )
)
class TeamListCreateView(generics.ListCreateAPIView):
    """Teams of the organization.

    GET returns all past and present teams, ordered by name (deleted teams
    have is_active=false). Optional filter: ?active=true or ?active=false.
    POST creates a team: name is required and must be unique, description
    is optional.
    """

    serializer_class = TeamSerializer

    def get_queryset(self):
        queryset = Team.objects.all()
        active = self.request.query_params.get("active")
        if active is not None:
            if active not in ("true", "false"):
                raise ValidationError({"active": "Use true or false."})
            queryset = queryset.filter(is_active=(active == "true"))
        return queryset.order_by("name")


class TeamDetailView(generics.RetrieveUpdateDestroyAPIView):
    """One team.

    GET returns the team (also when deleted, for past sprints). PATCH
    changes its name or description. DELETE
    deactivates the team: it stays in past sprints, and its members are
    moved to "Not in a team" in the current and future sprints.
    """

    queryset = Team.objects.all()
    serializer_class = TeamSerializer
    # only partial updates, no PUT
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def perform_destroy(self, instance):
        with transaction.atomic():
            instance.is_active = False
            instance.save(update_fields=["is_active"])
            # A sprint that hasn't ended yet is current or future.
            TeamMembership.objects.filter(
                team=instance, sprint__end_date__gte=date.today()
            ).delete()

@extend_schema_view(
    get=extend_schema(
        parameters=[
            OpenApiParameter(
                "user", OpenApiTypes.INT,
                description="Only the memberships of this user (user id).",
            ),
            OpenApiParameter(
                "sprint", OpenApiTypes.INT,
                description="Only the memberships of this sprint (sprint id).",
            ),
        ]
    )
)
class TeamMembershipListCreateView(generics.ListCreateAPIView):
    """Team memberships: which team a Developer is in for each sprint.

    GET returns the memberships, oldest sprint first. Optional filter:
    ?user= (a user id), e.g. to see a user's team history, and ?sprint=
    (a sprint id). POST adds a Developer to a team for a sprint: user, team
    and sprint are required, role (DEVELOPER or SCRUM_MASTER, default
    DEVELOPER) is optional. A Developer can be in only one team per sprint,
    and sprints that have ended can't be changed.
    """

    serializer_class = TeamMembershipSerializer

    def get_queryset(self):
        queryset = TeamMembership.objects.select_related(
            "user", "team", "sprint"
        ).prefetch_related("user__absences")
        user = self.request.query_params.get("user")
        if user is not None:
            if not user.isdigit():
                raise ValidationError({"user": "Use a user id, e.g. ?user=3."})
            queryset = queryset.filter(user_id=int(user))
        sprint = self.request.query_params.get("sprint")
        if sprint is not None:
            if not sprint.isdigit():
                raise ValidationError({"sprint": "Use a sprint id, e.g. ?sprint=2."})
            queryset = queryset.filter(sprint_id=int(sprint))
        return queryset.order_by("sprint__start_date", "team__name", "user__username")


class TeamMembershipDetailView(generics.RetrieveUpdateDestroyAPIView):
    """One team membership.

    GET returns it. PATCH moves the Developer to another team in the same
    sprint, or changes their role. DELETE removes the
    Developer from the team for that sprint ("Not in a team"). Memberships
    of sprints that have ended can't be changed or deleted.
    """

    queryset = TeamMembership.objects.select_related(
        "user", "team", "sprint"
    ).prefetch_related("user__absences")
    serializer_class = TeamMembershipSerializer
    # only partial updates, no PUT
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def perform_destroy(self, instance):
        if instance.sprint.end_date < date.today():
            raise ValidationError(
                {"sprint": "This sprint has already ended, so its teams can't be changed."}
            )
        instance.delete()


class TeamCapacityView(APIView):
    """Capacity of every team in a sprint, in story points (TEAM-7).

    GET ?sprint= (required, a sprint id) returns each team that has members
    in that sprint, ordered by name, with its capacity_points. Capacity is
    only given per team, never per member. It is calculated from the
    members' absences and can't be edited.
    """

    @extend_schema(
        parameters=[
            OpenApiParameter(
                "sprint", OpenApiTypes.INT, required=True,
                description="The sprint to calculate the capacity for (sprint id).",
            ),
        ],
        responses=TeamCapacitySerializer(many=True),
    )
    def get(self, request):
        sprint_id = request.query_params.get("sprint")
        if sprint_id is None or not sprint_id.isdigit():
            raise ValidationError({"sprint": "Use a sprint id, e.g. ?sprint=2."})
        sprint = get_object_or_404(Sprint, pk=int(sprint_id))

        memberships = (
            TeamMembership.objects.filter(sprint=sprint)
            .select_related("user", "team", "sprint")
            .prefetch_related("user__absences")
            .order_by("team__name")
        )
        by_team = {}
        for membership in memberships:
            by_team.setdefault(membership.team, []).append(membership)

        result = [
            {
                "team": team.pk,
                "team_name": team.name,
                "capacity_points": team_capacity_points(team_memberships),
            }
            for team, team_memberships in by_team.items()
        ]
        return Response(TeamCapacitySerializer(result, many=True).data)
    

