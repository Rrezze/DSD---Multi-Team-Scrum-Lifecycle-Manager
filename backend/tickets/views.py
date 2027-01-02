from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Max, Q
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import filters, generics
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from sprints.models import Sprint
from versions.models import Version
from teams.models import Team, delete_teams_if_unused

from .models import SprintHistory, Ticket
from .running import running_warnings
from .serializers import (
    ReorderBacklogSerializer,
    TicketPatchResponseSerializer,
    TicketSerializer,
    TicketUpdateSerializer,
)


def split_values(params, name):
    """Values of a filter that can take several of them separated by commas,
    e.g. ?status=WAITING_FOR_QA,IN_QA. None when the filter is not used."""
    value = params.get(name)
    if value is None:
        return None
    values = [part.strip() for part in value.split(",") if part.strip()]
    if not values:
        raise ValidationError({name: f"Give at least one value for {name}."})
    return values


@extend_schema_view(
    get=extend_schema(
        parameters=[
            OpenApiParameter(
                "type", OpenApiTypes.STR,
                description="Only tickets of this type, e.g. EPIC for the parent dropdown. "
                            "Several types can be given separated by commas, e.g. STORY,TASK. "
                            f"Values: {', '.join(Ticket.Type.values)}.",
            ),
            OpenApiParameter(
                "status", OpenApiTypes.STR,
                description="Only tickets with this status. Several statuses can be given "
                            "separated by commas, e.g. WAITING_FOR_QA,IN_QA. "
                            f"Values: {', '.join(Ticket.Status.values)}.",
            ),
            OpenApiParameter(
                "team", OpenApiTypes.STR,
                description="Only tickets of this team (team id), or 'none' for the "
                            "shared pool (tickets without a team). Several can be given "
                            "separated by commas, e.g. 1,2 or 1,none.",
            ),
            OpenApiParameter(
                "sprint", OpenApiTypes.STR,
                description="Only tickets of this sprint (sprint id), or 'none' for the "
                            "product backlog (tickets not in any sprint). Without it, "
                            "tickets of all sprints and of the backlog are returned.",
            ),
            OpenApiParameter(
                "done", OpenApiTypes.BOOL,
                description="'true' for only DONE tickets, 'false' for only tickets "
                            "that are not DONE. Without it, both are returned.",
            ),
            OpenApiParameter(
                "priority_level", OpenApiTypes.STR,
                description="Only tickets with this priority level. Several levels can be "
                            "given separated by commas, e.g. HIGH,MEDIUM. "
                            f"Values: {', '.join(Ticket.PriorityLevel.values)}.",
            ),
            OpenApiParameter(
                "points_min", OpenApiTypes.INT,
                description="Only tickets estimated at least this many points.",
            ),
            OpenApiParameter(
                "points_max", OpenApiTypes.INT,
                description="Only tickets estimated at most this many points.",
            ),
        ]
    ),
    post=extend_schema(
        parameters=[
            OpenApiParameter(
                "X-User-Id", OpenApiTypes.INT,
                location=OpenApiParameter.HEADER,
                required=True,
                description="ID of the user who creates the ticket, saved as created_by. "
                            "Without the ID of an active user, the request returns 400.",
            ),
        ]
    ),
)
class TicketListCreateView(generics.ListCreateAPIView):
    """Product backlog and sprint tickets.

    GET returns all tickets, in a sprint or not and in any status, ordered by
    priority (top of the backlog first). The filters narrow it down:
    ?sprint=none for the product backlog (tickets not in any sprint),
    ?sprint= (a sprint id) for the tickets of that sprint, e.g. ?sprint=3&team=1
    for a team board and ?sprint=3&team=none for sprint tickets no team has taken yet,
    ?done=true for only DONE tickets and ?done=false for the ones not DONE yet.
    For a sprint that has ended, ?sprint= also returns the tickets that were
    not done at its end and moved on (S5-01): they come with the status and
    teams they had in that sprint, "from_history": true and "moved_to_sprint"
    (the sprint they are in now, null for the backlog). The status, done and
    team filters use those saved values for them.
    Other optional filters: ?type=, ?status=, ?priority_level=, ?team= (a team id,
    or "none" for tickets without a team), ?points_min= and ?points_max=
    (estimate in story points) and ?search= (title and description,
    case-insensitive). They can be combined. ?type=, ?status=,
    ?priority_level= and ?team= also take several values separated by commas,
    e.g. ?status=WAITING_FOR_QA,IN_QA returns tickets in either status.

    POST creates a ticket. It goes to the bottom of the backlog
    (priority = last + 1), starts in TODO, is not in a sprint and is created
    by the user from the required X-User-Id header. For bugs, found_in may
    identify the product version where the bug was found; if omitted, the
    active version is used.
    """

    serializer_class = TicketSerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ["title", "description"]

    def get_queryset(self):
        params = self.request.query_params
        sprint = params.get("sprint")
        if sprint is None:
            queryset = Ticket.objects.all()
        elif sprint == "none":
            queryset = Ticket.objects.filter(sprint__isnull=True)
        elif sprint.isdigit() and Sprint.objects.filter(pk=int(sprint)).exists():
            queryset = Ticket.objects.filter(sprint_id=int(sprint))
        else:
            raise ValidationError(
                {"sprint": [f"Unknown sprint '{sprint}'. Use a sprint id or 'none'."]}
            )
        queryset = self.filter_by_ticket_state(queryset, params)
        return self.filter_by_details(queryset, params)

    def filter_by_ticket_state(self, queryset, params):
        """Filters on what can change from sprint to sprint: done, status and team."""
        done = params.get("done")
        if done == "true":
            queryset = queryset.filter(status=Ticket.Status.DONE)
        elif done == "false":
            queryset = queryset.exclude(status=Ticket.Status.DONE)
        elif done is not None:
            raise ValidationError({"done": "Use 'true' or 'false'."})
        statuses = self.choice_values(params, "status", Ticket.Status)
        if statuses is not None:
            queryset = queryset.filter(status__in=statuses)
        team_condition = self.team_condition(params, "teams")
        if team_condition is not None:
            # a ticket of two of the chosen teams must be listed only once
            queryset = queryset.filter(team_condition).distinct()
        return queryset

    def filter_by_details(self, queryset, params):
        """Filters on the ticket itself: type, priority level and points."""
        queryset = queryset.select_related(
            "created_by", "found_in", "completed_in_version", "parent"
        ).prefetch_related("assignees", "teams").annotate(
            carried_over_count=Count("sprint_history", distinct=True)
        )
        for name, choices in (("type", Ticket.Type), ("priority_level", Ticket.PriorityLevel)):
            values = split_values(params, name)
            if values is None:
                continue
            for value in values:
                if value not in choices.values:
                    raise ValidationError(
                        {name: f"Unknown {name} '{value}'. Use one of: {', '.join(choices.values)}."}
                    )
            queryset = queryset.filter(**{f"{name}__in": values})
        # Estimate in story points, e.g. to find small tickets that fill a
        # gap in a sprint. Tickets without an estimate are left out.
        for name, lookup in (("points_min", "gte"), ("points_max", "lte")):
            value = params.get(name)
            if value is None:
                continue
            if not value.isdigit():
                raise ValidationError({name: "Use a whole number, e.g. ?points_max=3."})
            queryset = queryset.filter(**{f"estimate_points__{lookup}": int(value)})
        return queryset.order_by("priority", "id")

    @staticmethod
    def choice_values(params, name, choices):
        values = split_values(params, name)
        if values is None:
            return None
        for value in values:
            if value not in choices.values:
                raise ValidationError(
                    {name: f"Unknown {name} '{value}'. Use one of: {', '.join(choices.values)}."}
                )
        return values

    @staticmethod
    def team_condition(params, field):
        """?team= as a Q on `field` (the ticket's teams or the history's teams)."""
        teams = split_values(params, "team")
        if teams is None:
            return None
        condition = Q()
        for team in teams:
            if team == "none":
                condition |= Q(**{f"{field}__isnull": True})
            elif team.isdigit() and Team.objects.filter(pk=int(team)).exists():
                condition |= Q(**{f"{field}__id": int(team)})
            else:
                raise ValidationError(
                    {"team": f"Unknown team '{team}'. Use a team id or 'none'."}
                )
        return condition

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        sprint = request.query_params.get("sprint", "")
        if sprint.isdigit():
            ended = Sprint.objects.filter(
                pk=int(sprint), end_date__lt=timezone.localdate()
            ).first()
            if ended is not None:
                history = self.history_tickets(ended, request.query_params)
                response.data = sorted(
                    list(response.data) + history,
                    key=lambda ticket: (ticket["priority"], ticket["id"]),
                )
        return response

    def history_tickets(self, sprint, params):
        """Tickets that left `sprint` unfinished, as they were at its end."""
        rows = SprintHistory.objects.filter(sprint=sprint).prefetch_related("teams")
        done = params.get("done")
        if done == "true":
            # history rows are only saved for tickets that were not done
            return []
        statuses = self.choice_values(params, "status", Ticket.Status)
        if statuses is not None:
            rows = rows.filter(status__in=statuses)
        team_condition = self.team_condition(params, "teams")
        if team_condition is not None:
            rows = rows.filter(team_condition).distinct()
        rows = {row.ticket_id: row for row in rows}
        tickets = self.filter_queryset(
            self.filter_by_details(Ticket.objects.filter(pk__in=rows), params)
        )
        result = []
        for ticket in tickets:
            row = rows[ticket.pk]
            data = dict(self.get_serializer(ticket).data)
            data["status"] = row.status
            data["teams"] = [team.pk for team in row.teams.all()]
            data["sprint"] = sprint.pk
            data["from_history"] = True
            data["moved_to_sprint"] = ticket.sprint_id
            result.append(data)
        return result

    def perform_create(self, serializer):
        user_id = self.request.headers.get("X-User-Id")
        if user_id is None:
            raise ValidationError({"X-User-Id": "User information not provided."})
        else:
            try:
                user_id = int(user_id)
            except ValueError:
                raise ValidationError({"X-User-Id": "Must be a valid user ID."})

            creator = get_user_model().objects.filter(pk=user_id, is_active=True).first()
            if creator is None:
                raise ValidationError({"X-User-Id": "User not found or inactive."})

        with transaction.atomic():
            last = Ticket.objects.aggregate(m=Max("priority"))["m"]
            serializer.save(priority=(last or 0) + 1, created_by=creator)


@extend_schema_view(
    patch=extend_schema(
        request=TicketUpdateSerializer, responses=TicketPatchResponseSerializer
    ),
)
class TicketDetailView(generics.RetrieveUpdateDestroyAPIView):
    """One ticket.

    GET returns the ticket. PATCH edits it: type, title, description, found_in,
    estimate_points, parent, priority_level, status, sprint, teams and assignees can be
    changed (teams: [] puts the ticket back in the shared pool, assignees: []
    removes everyone, only active Developers can be assigned, sprint: null puts it
    back at its previous position in the product backlog). A ticket can't be
    moved into or out of a sprint that has already ended. In a sprint, only
    teams of that sprint and Developers of the ticket's teams can be added;
    moving the ticket or changing its teams removes the ones that no longer
    fit, and other changes keep them. Backlog order is managed by
    reordering and preserved when tickets return from a sprint.
    DELETE removes the ticket and all its children (e.g. an epic with its
    stories and their tasks) and returns 204.
    A deleted team is kept while tickets use it: when a PATCH or DELETE takes
    it off its last ticket, and it's in no sprint, it's deleted for good.
    The PATCH response also has running_warnings: a warning for each team of
    the ticket that now has too many tickets In Progress or In QA in the
    sprint (PB-27, see GET /teams/running/). It's only filled when the status,
    sprint or teams changed, and the change is never blocked.
    """

    queryset = Ticket.objects.all()
    serializer_class = TicketUpdateSerializer
    # only partial updates, no PUT
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def perform_destroy(self, instance):
        # Collect the ticket and everything under it, level by level, then
        # delete from the deepest level up (a parent can't be deleted while
        # it still has children).
        with transaction.atomic():
            levels = [[instance.pk]]
            while True:
                children = list(
                    Ticket.objects.filter(parent_id__in=levels[-1]).values_list("pk", flat=True)
                )
                if not children:
                    break
                levels.append(children)
            team_ids = list(
                Team.objects.filter(
                    tickets__in=[pk for ids in levels for pk in ids]
                ).values_list("pk", flat=True)
            )
            for ids in reversed(levels):
                Ticket.objects.filter(pk__in=ids).delete()
            delete_teams_if_unused(team_ids)

    def perform_update(self, serializer):
        with transaction.atomic():
            was_done = serializer.instance.status == Ticket.Status.DONE
            before = set(serializer.instance.teams.values_list("pk", flat=True))
            old_status, old_sprint = serializer.instance.status, serializer.instance.sprint_id
            ticket = serializer.save()
            if not was_done and ticket.status == Ticket.Status.DONE:
                ticket.completed_in_version = (
                    Version.objects.select_for_update()
                    .filter(is_current=True)
                    .first()
                )
                ticket.save(update_fields=["completed_in_version"])
            elif ticket.status != Ticket.Status.DONE and ticket.completed_in_version_id:
                ticket.completed_in_version = None
                ticket.save(update_fields=["completed_in_version"])
            after = set(ticket.teams.values_list("pk", flat=True))
            delete_teams_if_unused(before - after)
        self.updated_ticket = ticket
        # only a change that can make a team run more tickets gets a warning
        self.running_changed = (
            ticket.status != old_status
            or ticket.sprint_id != old_sprint
            or after != before
        )

    def update(self, request, *args, **kwargs):
        # PB-27: say when the ticket's team now has too many tickets running.
        # Only a warning, the change itself is saved either way.
        response = super().update(request, *args, **kwargs)
        response.data["running_warnings"] = (
            running_warnings(self.updated_ticket) if self.running_changed else []
        )
        return response


class BacklogReorderView(generics.GenericAPIView):
    """Move one Product Backlog ticket before or after another ticket.

    The request contains only the moved ticket id, target ticket id, and placement.
    The server derives and saves the resulting order.
    """

    serializer_class = ReorderBacklogSerializer

    @extend_schema(request=ReorderBacklogSerializer, responses=TicketSerializer(many=True))
    def post(self, request):
        body = ReorderBacklogSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        ticket_id = body.validated_data["ticket_id"]
        target_ticket_id = body.validated_data["target_ticket_id"]
        placement = body.validated_data["placement"]

        with transaction.atomic():
            ordered = list(
                Ticket.objects.select_for_update()
                .exclude(status=Ticket.Status.DONE)
                .prefetch_related("parent")
                .order_by("priority", "id")
            )
            ticket_index = next(
                (index for index, ticket in enumerate(ordered) if ticket.pk == ticket_id),
                None,
            )
            if ticket_index is None:
                raise ValidationError(
                    {"ticket_id": "Ticket is not in the Product Backlog."}
                )
            if not any(ticket.pk == target_ticket_id for ticket in ordered):
                raise ValidationError(
                    {"target_ticket_id": "Target ticket is not in the Product Backlog."}
                )

            ticket = ordered.pop(ticket_index)
            target_index = next(
                index for index, item in enumerate(ordered)
                if item.pk == target_ticket_id
            )
            insert_index = target_index + (1 if placement == "after" else 0)
            ordered.insert(insert_index, ticket)
            for position, ticket in enumerate(ordered, start=1):
                ticket.priority = position
            Ticket.objects.bulk_update(ordered, ["priority"])

        return Response(TicketSerializer(ordered, many=True).data)
