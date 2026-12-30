import re

from rest_framework import serializers

from .models import (
    DEFAULT_ADMIN_USERNAME,
    DEFAULT_EM_USERNAME,
    DEFAULT_PO_USERNAME,
    Absence,
    User,
)


# Usernames are short names like "ana.petrovic", not emails.
USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9._]+$")


# Accounts created by migrations: username -> (role, label for messages)
DEFAULT_ACCOUNTS = {
    DEFAULT_PO_USERNAME: (User.Role.PRODUCT_OWNER, "Product Owner"),
    DEFAULT_EM_USERNAME: (User.Role.ENGINEERING_MANAGER, "Engineering Manager"),
    DEFAULT_ADMIN_USERNAME: (User.Role.ADMIN, "Admin"),
}


class UserSerializer(serializers.ModelSerializer):
    """A user as sent to and returned by the API. There is no password:
    login only needs the username for now."""

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "role", "is_active"]
        read_only_fields = ["id", "is_active"]

    def validate_username(self, value):
        if not USERNAME_PATTERN.match(value):
            raise serializers.ValidationError(
                "Username can only contain letters, numbers, dots and underscores."
            )
        # Login ignores upper/lower case, so "Ana" and "ana" can't both be
        # active. A deleted (deactivated) user doesn't block its old username.
        others = User.objects.filter(is_active=True, username__iexact=value)
        if self.instance is not None:
            others = others.exclude(pk=self.instance.pk)
        if others.exists():
            raise serializers.ValidationError("A user with that username already exists.")
        return value

    def validate_email(self, value):
        # Two active users can't share an email. Empty email is allowed for
        # many users, and a deactivated user doesn't block its old email.
        if not value:
            return value
        others = User.objects.filter(is_active=True, email__iexact=value)
        if self.instance is not None:
            others = others.exclude(pk=self.instance.pk)
        if others.exists():
            raise serializers.ValidationError("A user with that email already exists.")
        return value

    def validate(self, attrs):
        # The default PO, EM and Admin can be renamed (first/last name, email), but
        # their username and role must stay.
        user = self.instance
        if user is not None and user.username in DEFAULT_ACCOUNTS:
            role, label = DEFAULT_ACCOUNTS[user.username]
            if attrs.get("username", user.username) != user.username:
                raise serializers.ValidationError(
                    {"username": f"The default {label}'s username can't be changed."}
                )
            if attrs.get("role", user.role) != role:
                raise serializers.ValidationError(
                    {"role": f"The default {label}'s role can't be changed."}
                )
        return attrs

    def create(self, validated_data):
        # create_user leaves the user without a usable password
        return User.objects.create_user(**validated_data)


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()


MAX_HOURS_PER_DAY = 8


class AbsenceSerializer(serializers.ModelSerializer):
    """An absence of a user. The user comes from the URL (or from the
    absence when editing), never from the body."""

    class Meta:
        model = Absence
        fields = ["id", "user", "start_date", "end_date", "reason", "hours"]
        read_only_fields = ["id", "user"]

    def validate(self, attrs):
        # On edit (PATCH) only the changed fields are sent, so the missing
        # ones come from the absence that is being edited.
        absence = self.instance
        user = absence.user if absence is not None else self.context["user"]
        if not user.is_active:
            raise serializers.ValidationError("This user is deactivated.")

        def current(name):
            if name in attrs:
                return attrs[name]
            return getattr(absence, name) if absence is not None else None

        start, end, hours = current("start_date"), current("end_date"), current("hours")
        if end < start:
            raise serializers.ValidationError(
                {"end_date": "The absence can't end before it starts."}
            )
        if hours is not None:
            if start != end:
                raise serializers.ValidationError(
                    {"hours": "Hours can only be set for a one-day absence."}
                )
            if not 1 <= hours <= MAX_HOURS_PER_DAY:
                raise serializers.ValidationError(
                    {"hours": f"Hours must be between 1 and {MAX_HOURS_PER_DAY}."}
                )
        # Two absences of the same user on the same days would count twice.
        # When editing, the absence itself doesn't count.
        overlapping = user.absences.filter(start_date__lte=end, end_date__gte=start)
        if absence is not None:
            overlapping = overlapping.exclude(pk=absence.pk)
        if overlapping.exists():
            raise serializers.ValidationError(
                "This user already has an absence in this period."
            )
        return attrs
