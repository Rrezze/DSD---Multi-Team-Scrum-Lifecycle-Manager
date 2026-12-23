from datetime import date

from django.db import transaction
from django.db.models import Q
from django.db.models.deletion import ProtectedError
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import generics
from rest_framework.exceptions import ValidationError

from .models import Version
from .serializers import VersionSerializer


@extend_schema_view(
    get=extend_schema(
        parameters=[
            OpenApiParameter(
                "status",
                OpenApiTypes.STR,
                enum=["active", "inactive"],
                description="Filter by whether the version is current.",
            ),
            OpenApiParameter(
                "start_date",
                OpenApiTypes.DATE,
                description=(
                    "Inclusive lower bound of a date interval. May be used alone; "
                    "versions ending on or after this date, or with no end date, "
                    "are included."
                ),
            ),
            OpenApiParameter(
                "end_date",
                OpenApiTypes.DATE,
                description=(
                    "Inclusive upper bound of a date interval. May be used alone; "
                    "versions starting on or before this date are included. When "
                    "both bounds are supplied, versions overlapping the interval "
                    "are included."
                ),
            ),
            OpenApiParameter(
                "name",
                OpenApiTypes.STR,
                description="Case-insensitive partial match on version name.",
            ),
        ]
    )
)
class VersionListCreateView(generics.ListCreateAPIView):
    """List and create versions."""

    serializer_class = VersionSerializer

    def get_queryset(self):
        queryset = Version.objects.all()

        status_filter = self.request.query_params.get("status")
        if status_filter is not None:
            if status_filter not in ("active", "inactive"):
                raise ValidationError(
                    {"status": "Use 'active' or 'inactive'."}
                )
            queryset = queryset.filter(is_current=status_filter == "active")

        name_filter = self.request.query_params.get("name")
        if name_filter is not None:
            name_filter = name_filter.strip()
            if not name_filter:
                raise ValidationError({"name": "Give a non-empty search value."})
            queryset = queryset.filter(name__icontains=name_filter)

        start_filter = self.request.query_params.get("start_date")
        end_filter = self.request.query_params.get("end_date")
        interval = {}
        for name, value in (("start_date", start_filter), ("end_date", end_filter)):
            if value is None:
                continue
            try:
                parsed_date = date.fromisoformat(value)
            except ValueError:
                raise ValidationError(
                    {name: "Use a valid date in YYYY-MM-DD format."}
                )
            if parsed_date.isoformat() != value:
                raise ValidationError(
                    {name: "Use a valid date in YYYY-MM-DD format."}
                )
            interval[name] = parsed_date

        if "start_date" in interval and "end_date" in interval:
            if interval["end_date"] < interval["start_date"]:
                raise ValidationError({"end_date": "Must be on or after start_date."})

        if "end_date" in interval:
            queryset = queryset.filter(
                start_date__lte=interval["end_date"],
            )
        if "start_date" in interval:
            queryset = queryset.filter(
                Q(end_date__isnull=True)
                | Q(end_date__gte=interval["start_date"])
            )

        return queryset.order_by("-is_current", "start_date", "id")

    def perform_create(self, serializer):
        with transaction.atomic():
            current = (
                Version.objects.select_for_update()
                .filter(is_current=True)
                .first()
            )
            if serializer.validated_data.get("is_current", False) or current is None:
                Version.objects.filter(is_current=True).update(is_current=False)
                serializer.save(is_current=True)
            else:
                serializer.save()


class VersionDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Retrieve, partially update, or delete one version."""

    queryset = Version.objects.all()
    serializer_class = VersionSerializer
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def perform_update(self, serializer):
        with transaction.atomic():
            current = (
                Version.objects.select_for_update()
                .filter(is_current=True)
                .first()
            )
            requested_current = serializer.validated_data.get("is_current")
            if current is None and requested_current is not True:
                raise ValidationError(
                    {"is_current": "At least one version must remain active."}
                )
            if requested_current is False and serializer.instance.is_current:
                raise ValidationError(
                    {"is_current": "At least one version must remain active."}
                )
            if requested_current is True:
                Version.objects.filter(is_current=True).exclude(
                    pk=serializer.instance.pk
                ).update(is_current=False)
            serializer.save()

    def perform_destroy(self, instance):
        if instance.is_default:
            raise ValidationError({"detail": "The default version cannot be deleted."})
        try:
            with transaction.atomic():
                current = (
                    Version.objects.select_for_update()
                    .filter(is_current=True)
                    .first()
                )
                if current is None or current.pk == instance.pk:
                    raise ValidationError(
                        {"is_current": "Cannot delete the active version."}
                    )
                instance.delete()
        except ProtectedError as error:
            raise ValidationError(
                {"detail": "This version is used by a ticket and can't be deleted."}
            ) from error
