from datetime import date

from django.db import transaction
from django.db import IntegrityError
from django.db.models import Q
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from sprints.models import Sprint
from tickets.running import running_overview
from users.models import User

from .capacity import availability_percent, team_capacity_points
from .models import Team, TeamMembership, TeamSprint, TeamSprintCapacity
from .serializers import (
    TeamRunningSerializer,
    AddTeamToSprintResponseSerializer,
    AddTeamToSprintSerializer,
    RefinedCapacitySerializer,
    TeamCapacitySerializer,
    TeamMembershipSerializer,
    TeamSerializer,
    MemberAvailabilitySerializer
)

def sprints_from(sprint, apply_to):
    """The sprint, plus the sprints after it when apply_to is following."""
    if apply_to == "following":
        return Sprint.objects.filter(start_date__gte=sprint.start_date)
    return Sprint.objects.filter(pk=sprint.pk)


def add_team_to_sprints(team, sprints):
    """Make the team part of these sprints (skips the ones it's already in)."""
    TeamSprint.objects.bulk_create(
        [TeamSprint(team=team, sprint=sprint) for sprint in sprints],
        ignore_conflicts=True,
    )

def drop_capacity_of_empty_teams(team, sprints):
    """A team without members in a sprint can't have a refined capacity
    there (like PUT /teams/<id>/capacity/), so it's removed when the
    team's last member leaves. A new member starts from the calculated one."""
    TeamSprintCapacity.objects.filter(team=team, sprint__in=sprints).exclude(
        sprint__in=TeamMembership.objects.filter(team=team).values("sprint")
    ).delete()

@extend_schema_view(
    get=extend_schema(
        parameters=[
            OpenApiParameter(
                "active", OpenApiTypes.BOOL,
                description="true: only active teams, false: only deleted teams. "
                            "Without it, all teams.",
            ),
            OpenApiParameter(
                "sprint", OpenApiTypes.INT,
                description="Only the teams that are part of this sprint "
                            "(sprint id), also deleted ones in past sprints.",
            ),
        ]
    )
)
class TeamListCreateView(generics.ListCreateAPIView):
    """Teams of the organization.

    GET returns all past and present teams, ordered by name (deleted teams
    have is_active=false). Optional filters: ?active=true or ?active=false,
    and ?sprint= (a sprint id) for the teams that are part of that sprint.
    POST creates a team: name is required and must be unique, description
    is optional. With sprint (and apply_to=following), the team is part of
    that sprint (and of the sprints after it); other sprints don't change.
    Only a team created with apply_to=following is also in new sprints.
    """

    serializer_class = TeamSerializer

    def get_queryset(self):
        queryset = Team.objects.all()
        active = self.request.query_params.get("active")
        if active is not None:
            if active not in ("true", "false"):
                raise ValidationError({"active": "Use true or false."})
            queryset = queryset.filter(is_active=(active == "true"))
        sprint = self.request.query_params.get("sprint")
        if sprint is not None:
            if not sprint.isdigit():
                raise ValidationError({"sprint": "Use a sprint id, e.g. ?sprint=2."})
            queryset = queryset.filter(team_sprints__sprint_id=int(sprint))
        return queryset.order_by("name")

    def perform_create(self, serializer):
        # sprint and apply_to aren't team fields, so they're taken out first.
        sprint = serializer.validated_data.pop("sprint", None)
        apply_to = serializer.validated_data.pop("apply_to", "sprint")
        with transaction.atomic():
            team = serializer.save(
                in_new_sprints=sprint is not None and apply_to == "following"
            )
            if sprint is not None:
                add_team_to_sprints(team, sprints_from(sprint, apply_to))


class TeamDetailView(generics.RetrieveUpdateDestroyAPIView):
    """One team.

    GET returns the team (also when deleted, for past sprints). PATCH
    changes its name or description. DELETE ?sprint=<id> removes the team
    from that sprint, and with &apply_to=following also from the sprints
    after it: its members go to "Not in a team" there and its refined
    capacity is removed. Without sprint, it's removed from every current
    and future sprint. Sprints that have ended can't be changed. A team
    left in no current or future sprint is deleted completely if it was
    never in an ended sprint (no TeamSprint or membership there) and has no
    tickets. Otherwise it is deactivated: it stays in past sprints and on
    its tickets, and its name can be used again. New sprints don't start
    with the team anymore when it's deactivated, or deleted with
    apply_to=following or without sprint.
    """

    queryset = Team.objects.all()
    serializer_class = TeamSerializer
    # only partial updates, no PUT
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def perform_destroy(self, instance):
        # DELETE has no body, so sprint and apply_to come from the URL.
        sprint_id = self.request.query_params.get("sprint")
        apply_to = self.request.query_params.get("apply_to", "sprint")
        if apply_to not in ("sprint", "following"):
            raise ValidationError({"apply_to": "Use sprint or following."})
        if sprint_id is None:
            # A sprint that hasn't ended yet is current or future.
            sprints = Sprint.objects.filter(end_date__gte=date.today())
        else:
            if not sprint_id.isdigit():
                raise ValidationError({"sprint": "Use a sprint id, e.g. ?sprint=2."})
            sprint = Sprint.objects.filter(pk=int(sprint_id)).first()
            if sprint is None:
                raise ValidationError({"sprint": "This sprint doesn't exist."})
            # Past sprints keep their teams as they were (TEAM-5a).
            if sprint.end_date < date.today():
                raise ValidationError(
                    {"sprint": "This sprint has already ended, so its teams can't be changed."}
                )
            sprints = sprints_from(sprint, apply_to)
        with transaction.atomic():
            for model in (TeamMembership, TeamSprintCapacity, TeamSprint):
                model.objects.filter(team=instance, sprint__in=sprints).delete()
            if sprint_id is None or apply_to == "following":
                # New sprints don't start with it or put its members back in
                # it, nor use its refined capacity if it's added back later.
                User.objects.filter(default_team=instance).update(default_team=None)
                instance.default_refined_points = None
                instance.in_new_sprints = False
                instance.save(
                    update_fields=["default_refined_points", "in_new_sprints"]
                )
            still_planned = TeamSprint.objects.filter(
                team=instance, sprint__end_date__gte=date.today()
            ).exists()
            if not still_planned:
                ended = Q(sprint__end_date__lt=date.today())
                in_ended_sprint = (
                    TeamSprint.objects.filter(ended, team=instance).exists()
                    or TeamMembership.objects.filter(ended, team=instance).exists()
                )
                if in_ended_sprint or instance.tickets.exists():
                    # Kept for the history of past sprints and for its
                    # tickets (see delete_teams_if_unused).
                    instance.is_active = False
                    # If it's added back later, it's only in that sprint.
                    instance.in_new_sprints = False
                    instance.save(update_fields=["is_active", "in_new_sprints"])
                else:
                    # Nothing to keep, so it's gone completely.
                    instance.delete()

def later_memberships(membership):
    """The same user's memberships in the sprints after this one."""
    return TeamMembership.objects.filter(
        user=membership.user,
        sprint__start_date__gt=membership.sprint.start_date,
    )

def set_default_team(membership):
    """New sprints put the user in this team too, if they start with it."""
    if membership.team.in_new_sprints:
        User.objects.filter(pk=membership.user_id).update(
            default_team=membership.team
        )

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
    and sprints that have ended can't be changed. With apply_to=following,
    the Developer is also in this team in the later sprints the team is part
    of: added where they have no team yet, and moved here where they are in
    another team. The other later sprints don't change.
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
    
    def perform_create(self, serializer):
        # apply_to isn't a model field, so it's taken out before saving.
        apply_to = serializer.validated_data.pop("apply_to", "sprint")
        with transaction.atomic():
            membership = serializer.save()
            # The team is part of every sprint it has members in.
            add_team_to_sprints(membership.team, [membership.sprint])
            if apply_to == "following":
                set_default_team(membership)
                # Only the later sprints the team is part of change.
                team_sprints = TeamSprint.objects.filter(
                    team=membership.team
                ).values("sprint")
                # Later sprints where the Developer is in another team:
                # move them to this team.
                later = later_memberships(membership).filter(sprint__in=team_sprints)
                # Teams they leave there may be left without members.
                left_teams = list(
                    later.exclude(team=membership.team).values_list("team_id", "sprint_id")
                )
                later.update(team=membership.team, role=membership.role)
                for team_id, sprint_id in left_teams:
                    drop_capacity_of_empty_teams(team_id, [sprint_id])
                # Later sprints where they aren't in a team yet: add them.
                taken = TeamMembership.objects.filter(
                    user=membership.user
                ).values("sprint")
                later_sprints = Sprint.objects.filter(
                    start_date__gt=membership.sprint.start_date,
                    pk__in=team_sprints,
                ).exclude(pk__in=taken)
                TeamMembership.objects.bulk_create([
                    TeamMembership(
                        user=membership.user, team=membership.team,
                        sprint=sprint, role=membership.role,
                    )
                    for sprint in later_sprints
                ])

@extend_schema_view(
    delete=extend_schema(
        parameters=[
            OpenApiParameter(
                "apply_to", OpenApiTypes.STR, enum=["sprint", "following"],
                description="sprint (default): only this sprint. following: "
                            "also remove the Developer from this team in the "
                            "sprints after it.",
            ),
        ]
    )
)

class TeamMembershipDetailView(generics.RetrieveUpdateDestroyAPIView):
    """One team membership.

    GET returns it. PATCH moves the Developer to another team in the same
    sprint, or changes their role. DELETE removes the
    Developer from the team for that sprint ("Not in a team"). Memberships
    of sprints that have ended can't be changed or deleted. 
    PATCH and DELETE take apply_to (sprint or following; for DELETE as ?apply_to=): 
    with following, the same change is made in the sprints after this one
    (moving to another team: only in the sprints that team is part of).
    """

    queryset = TeamMembership.objects.select_related(
        "user", "team", "sprint"
    ).prefetch_related("user__absences")
    serializer_class = TeamMembershipSerializer
    # only partial updates, no PUT
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def perform_update(self, serializer):
        apply_to = serializer.validated_data.pop("apply_to", "sprint")
        # The team before the change: only later memberships in that same
        # team follow, so plans in other teams are kept (like POST and DELETE).
        old_team = serializer.instance.team
        # Moving to another team makes them a Developer there: a Scrum
        # Master is SM of their old team only (like removing and adding them).
        if serializer.validated_data.get("team", old_team) != old_team:
            serializer.validated_data["role"] = TeamMembership.Role.DEVELOPER
        try:
            with transaction.atomic():
                membership = serializer.save()
                sprints = [membership.sprint]
                # The team is part of every sprint it has members in.
                add_team_to_sprints(membership.team, sprints)
                if apply_to == "following":
                    later = later_memberships(membership).filter(team=old_team)
                    if membership.team != old_team:
                        set_default_team(membership)
                        # They stay in the old team where the new one isn't.
                        later = later.filter(
                            sprint__in=TeamSprint.objects.filter(
                                team=membership.team
                            ).values("sprint")
                        )
                    sprints += list(Sprint.objects.filter(pk__in=later.values("sprint")))
                    later.update(team=membership.team, role=membership.role)
                if old_team != membership.team:
                    drop_capacity_of_empty_teams(old_team, sprints)
        except IntegrityError:
            # Two Developers took the Scrum Master role at the same time.
            raise ValidationError(
                {"role": "Someone else just became the Scrum Master of this team in this sprint."}
            )

    def perform_destroy(self, instance):
        if instance.sprint.end_date < date.today():
            raise ValidationError(
                {"sprint": "This sprint has already ended, so its teams can't be changed."}
            )
        # DELETE has no body, so apply_to comes from the URL.
        apply_to = self.request.query_params.get("apply_to", "sprint")
        if apply_to not in ("sprint", "following"):
            raise ValidationError({"apply_to": "Use sprint or following."})
        with transaction.atomic():
            team = instance.team
            sprint_ids = [instance.sprint_id]
            if apply_to == "following":
                later = later_memberships(instance).filter(team=team)
                sprint_ids += list(later.values_list("sprint_id", flat=True))
                later.delete()
                # New sprints don't put them back in this team (a default
                # team set elsewhere is kept).
                User.objects.filter(
                    pk=instance.user_id, default_team=team
                ).update(default_team=None)
            instance.delete()
            drop_capacity_of_empty_teams(team, sprint_ids)


class TeamCapacityView(APIView):
    """Capacity of every team in a sprint, in story points (TEAM-7, S4-18).

    GET ?sprint= (required, a sprint id) returns each team that has members
    in that sprint, ordered by name, with:
    - calculated_capacity_points: calculated from the members' absences,
    - refined_capacity_points: the value the EM set for this sprint, or null,
    - capacity_points: the refined value if set, otherwise the calculated one.
    Capacity is only given per team, never per member. The refined value is
    set with PUT /teams/<id>/capacity/.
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

        refined = dict(
            TeamSprintCapacity.objects.filter(sprint=sprint).values_list(
                "team_id", "refined_points"
            )
        )

        result = []
        for team, team_memberships in by_team.items():
            calculated = team_capacity_points(team_memberships)
            refined_points = refined.get(team.pk)
            result.append(
                {
                    "team": team.pk,
                    "team_name": team.name,
                    "capacity_points": (
                        calculated if refined_points is None else refined_points
                    ),
                    "calculated_capacity_points": calculated,
                    "refined_capacity_points": refined_points,
                }
            )
        return Response(TeamCapacitySerializer(result, many=True).data)
    
class TeamRunningView(APIView):
    """Tickets running in each team of a sprint (PB-27, S5-08).

    GET ?sprint= (required, a sprint id) and optionally ?team= returns each
    team that has members or running tickets in that sprint, ordered by name,
    with its members, its tickets In Progress or In QA, the most it can have
    (1.5 per member) and too_many_running with a warning text such as
    "You have 5 people and 8 tickets running". It's only a warning: changing
    a ticket's status is never blocked. PATCH /tickets/<id>/ also returns
    running_warnings for the ticket's teams.
    """

    @extend_schema(
        parameters=[
            OpenApiParameter(
                "sprint", OpenApiTypes.INT, required=True,
                description="The sprint to count the running tickets in (sprint id).",
            ),
            OpenApiParameter(
                "team", OpenApiTypes.INT, required=False,
                description="Only this team (team id).",
            ),
        ],
        responses=TeamRunningSerializer(many=True),
    )
    def get(self, request):
        sprint_id = request.query_params.get("sprint")
        if sprint_id is None or not sprint_id.isdigit():
            raise ValidationError({"sprint": "Use a sprint id, e.g. ?sprint=2."})
        team_id = request.query_params.get("team")
        if team_id is not None and not team_id.isdigit():
            raise ValidationError({"team": "Use a team id, e.g. ?team=3."})
        sprint = get_object_or_404(Sprint, pk=int(sprint_id))
        team_ids = {int(team_id)} if team_id is not None else None
        return Response(
            TeamRunningSerializer(running_overview(sprint, team_ids), many=True).data
        )


class TeamAvailabilityView(APIView):
    """Availability of the Developers in a sprint, in % (TEAM-8).

    GET ?sprint= (required, a sprint id) returns every active Developer and
    every member of a team in that sprint (also deleted ones, for past
    sprints), with the % of the sprint's working hours they are available,
    calculated from their absences. Only a percentage is given per member:
    capacity in points is only given per team (GET /teams/capacity/).
    """

    @extend_schema(
        parameters=[
            OpenApiParameter(
                "sprint", OpenApiTypes.INT, required=True,
                description="The sprint to calculate the availability for (sprint id).",
            ),
        ],
        responses=MemberAvailabilitySerializer(many=True),
    )
    def get(self, request):
        sprint_id = request.query_params.get("sprint")
        if sprint_id is None or not sprint_id.isdigit():
            raise ValidationError({"sprint": "Use a sprint id, e.g. ?sprint=2."})
        sprint = get_object_or_404(Sprint, pk=int(sprint_id))

        users = (
            User.objects.filter(
                Q(is_active=True, role=User.Role.DEVELOPER)
                | Q(team_memberships__sprint=sprint)
            )
            .distinct()
            .prefetch_related("absences")
            .order_by("id")
        )
        result = [
            {"user": user.pk, "availability_percent": availability_percent(user, sprint)}
            for user in users
        ]
        return Response(MemberAvailabilitySerializer(result, many=True).data)
    
class TeamRefinedCapacityView(APIView):
    """Refined capacity of one team in one sprint.

    PUT {"sprint": <id>, "refined_points": <points>} sets it: from then on,
    capacity_points in GET /teams/capacity/ is this value instead of the
    calculated one. PUT with "refined_points": null removes it, so the team
    goes back to the calculated capacity. With "apply_to": "following", the
    same change is made in the sprints after this one where the team has
    members. Teams of a sprint that has already ended can't be changed.
    """

    @extend_schema(request=RefinedCapacitySerializer, responses=RefinedCapacitySerializer)
    def put(self, request, pk):
        team = get_object_or_404(Team, pk=pk)
        serializer = RefinedCapacitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sprint = serializer.validated_data["sprint"]
        refined_points = serializer.validated_data["refined_points"]
        apply_to = serializer.validated_data["apply_to"]

        if sprint.end_date < date.today():
            raise ValidationError(
                {"sprint": "This sprint has already ended, so its teams can't be changed."}
            )
        if not team.is_active:
            raise ValidationError({"team": "This team has been deleted."})
        if not TeamMembership.objects.filter(team=team, sprint=sprint).exists():
            raise ValidationError({"team": "This team has no members in this sprint."})

        sprints = [sprint]
        if apply_to == "following":
            # Later sprints where the team has members (the others don't
            # show the team, so they get no capacity).
            sprints += Sprint.objects.filter(
                start_date__gt=sprint.start_date,
                team_memberships__team=team,
            ).distinct()

        with transaction.atomic():
            for each_sprint in sprints:
                if refined_points is None:
                    TeamSprintCapacity.objects.filter(
                        team=team, sprint=each_sprint
                    ).delete()
                else:
                    TeamSprintCapacity.objects.update_or_create(
                        team=team, sprint=each_sprint,
                        defaults={"refined_points": refined_points},
                    )
            if apply_to == "following":
                # New sprints start with this capacity (null: the calculated one).
                team.default_refined_points = refined_points
                team.save(update_fields=["default_refined_points"])
        return Response({
            "sprint": sprint.pk,
            "refined_points": refined_points,
            "apply_to": apply_to,
        })


class AddTeamToSprintView(APIView):
    """Add an existing team to a sprint (S5-U5b).

    POST {"sprint": <id>} adds the team to that sprint only; the other
    sprints don't change. A deleted team is made active again (its name
    must not be taken by another active team). With "with_members"
    (default true), the members it had in its last sprint before this one
    are added to this sprint as Developers: only active Developers who are
    not in a team in this sprint yet. New sprints aren't affected: neither
    the team nor its members are added to them because of this. Sprints that
    have ended can't be changed. Returns the team and the number of people
    added.
    """

    @extend_schema(
        request=AddTeamToSprintSerializer,
        responses={201: AddTeamToSprintResponseSerializer},
    )
    def post(self, request, pk):
        team = get_object_or_404(Team, pk=pk)
        serializer = AddTeamToSprintSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sprint = serializer.validated_data["sprint"]
        with_members = serializer.validated_data["with_members"]

        if sprint.end_date < date.today():
            raise ValidationError(
                {"sprint": "This sprint has already ended, so its teams can't be changed."}
            )
        if TeamSprint.objects.filter(team=team, sprint=sprint).exists():
            raise ValidationError({"sprint": "This team is already in this sprint."})
        name_taken = {
            "name": f"There is already an active team called {team.name}. "
                    "Rename one of them first."
        }
        if not team.is_active and Team.objects.filter(
            is_active=True, name__iexact=team.name
        ).exists():
            raise ValidationError(name_taken)

        try:
            with transaction.atomic():
                if not team.is_active:
                    team.is_active = True
                    team.save(update_fields=["is_active"])
                add_team_to_sprints(team, [sprint])
                members_added = 0
                if with_members:
                    members_added = self.add_members(team, sprint)
        except IntegrityError:
            # Another team with this name became active at the same time.
            raise ValidationError(name_taken)

        return Response(
            {"team": TeamSerializer(team).data, "members_added": members_added},
            status=status.HTTP_201_CREATED,
        )

    def add_members(self, team, sprint):
        # The last sprint before this one that the team was part of.
        last = (
            Sprint.objects.filter(
                start_date__lt=sprint.start_date, team_sprints__team=team
            )
            .order_by("-start_date")
            .first()
        )
        if last is None:
            return 0
        # One team per user per sprint: whoever has a team here is skipped.
        members = list(
            User.objects.filter(
                is_active=True,
                role=User.Role.DEVELOPER,
                team_memberships__team=team,
                team_memberships__sprint=last,
            ).exclude(team_memberships__sprint=sprint)
        )
        TeamMembership.objects.bulk_create([
            TeamMembership(
                user=user, team=team, sprint=sprint,
                role=TeamMembership.Role.DEVELOPER,
            )
            for user in members
        ])
        return len(members)
