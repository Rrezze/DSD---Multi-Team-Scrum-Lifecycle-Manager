"""Example data for local development (S5-U6).

Everyone has their own local database, so this fills it with the same data
for everyone: users with every role, four teams, finished, active and planned
sprints with memberships, capacities and absences, and the tickets of a
made-up product (TripNest, a travel booking app) in every status, both in the
sprints and in the product backlog.

The sprints are placed around today, every two weeks from the fixed
"Sprint 1" (30/11/2026), so the data always looks current. A sprint that
already exists with the same dates is used as it is; a slot that would
overlap another sprint is left out.

Everything created here can be found again (see is_demo_* below), so
`seed_demo_data --reset` deletes only this data and never anything else.
Demo users have no password, like the default `po` and `em` users, who stay
the Product Owner and the Engineering Manager.
"""

import random
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.db import transaction
from django.db.models import Max, Q

from sprints.models import Sprint
from teams.models import Team, TeamMembership, TeamSprint, TeamSprintCapacity
from users.models import Absence
from versions.models import Version

from .models import SprintHistory, Ticket

# The fixed "Sprint 1" created by a migration; demo sprints follow its rhythm.
SPRINT_ANCHOR = date(2026, 11, 30)
SPRINT_DAYS = 14
# Sprints around today: 3 finished, the active one and 2 planned.
SPRINTS_BEFORE = 3
SPRINTS_AFTER = 2

EMAIL_DOMAIN = "demo.scrum.test"
TEAM_NOTE = "Example team (seed_demo_data)."

Role = get_user_model().Role
Status = Ticket.Status
Type = Ticket.Type
Level = Ticket.PriorityLevel

# username, first name, last name, role. The Product Owner and the
# Engineering Manager are the default `po` and `em` users.
PEOPLE = [
    # Aurora - web frontend
    ("sofia.lindqvist", "Sofia", "Lindqvist", Role.DEVELOPER),
    ("jonas.weber", "Jonas", "Weber", Role.DEVELOPER),
    ("amira.haddad", "Amira", "Haddad", Role.DEVELOPER),
    ("lucas.moreau", "Lucas", "Moreau", Role.DEVELOPER),
    ("ines.costa", "Ines", "Costa", Role.DEVELOPER),
    # Nebula - backend
    ("erik.nilsson", "Erik", "Nilsson", Role.DEVELOPER),
    ("priya.sharma", "Priya", "Sharma", Role.DEVELOPER),
    ("tomas.novak", "Tomas", "Novak", Role.DEVELOPER),
    ("hana.suzuki", "Hana", "Suzuki", Role.DEVELOPER),
    ("david.okafor", "David", "Okafor", Role.DEVELOPER),
    # Quasar - mobile
    ("elena.petrova", "Elena", "Petrova", Role.DEVELOPER),
    ("mateo.garcia", "Mateo", "Garcia", Role.DEVELOPER),
    ("noor.khan", "Noor", "Khan", Role.DEVELOPER),
    ("filip.horvat", "Filip", "Horvat", Role.DEVELOPER),
    # Pulsar - QA and DevOps
    ("anna.kowalska", "Anna", "Kowalska", Role.DEVELOPER),
    ("oliver.smith", "Oliver", "Smith", Role.DEVELOPER),
    ("mia.jensen", "Mia", "Jensen", Role.DEVELOPER),
    ("luka.babic", "Luka", "Babic", Role.DEVELOPER),
    # not in a team yet
    ("sara.ahmed", "Sara", "Ahmed", Role.DEVELOPER),
]

# team name -> (description, scrum master, developers)
TEAMS = {
    "Aurora": (
        "Web frontend: search, booking pages and the admin dashboard.",
        "sofia.lindqvist",
        ["jonas.weber", "amira.haddad", "lucas.moreau", "ines.costa"],
    ),
    "Nebula": (
        "Backend and APIs: accounts, bookings and payments.",
        "erik.nilsson",
        ["priya.sharma", "tomas.novak", "hana.suzuki", "david.okafor"],
    ),
    "Quasar": (
        "Mobile app for iOS and Android.",
        "elena.petrova",
        ["mateo.garcia", "noor.khan", "filip.horvat"],
    ),
    "Pulsar": (
        "QA, test automation and DevOps.",
        "anna.kowalska",
        ["oliver.smith", "mia.jensen", "luka.babic"],
    ),
}
# David moves from Nebula to Quasar from the active sprint on.
TEAM_CHANGE = ("david.okafor", "Quasar")

SPRINT_GOALS = [
    "Accounts and a first search that works end to end.",
    "Book a room and pay for it.",
    "Reviews, notifications and a faster search.",
    "Mobile booking flow and the admin dashboard.",
    "Loyalty programme and payment refunds.",
    "Stability, performance and release preparation.",
]

# (title, team, priority level, story description, [(type, title, points)])
# Epics are grouped with their stories; the stories are planned in this order.
T, B = Type.TASK, Type.BUG
CATALOG = [
    ("User accounts", "Nebula", "Sign-up, login, profiles and account security.", [
        ("Sign up with email", "Nebula", Level.HIGH,
         "As a traveller, I want to create an account with my email, so that my bookings are saved.",
         [(T, "Create the user registration endpoint", 3), (T, "Send the email verification link", 2),
          (T, "Sign-up form with validation", 3), (B, "Verification link expires too early", 1)]),
        ("Log in and log out", "Nebula", Level.HIGH,
         "As a traveller, I want to log in and out safely, so that nobody else uses my account.",
         [(T, "Session login and logout API", 3), (T, "Login page with error messages", 2),
          (T, "Lock the account after 5 wrong passwords", 2)]),
        ("Reset a forgotten password", "Nebula", Level.MEDIUM,
         "As a traveller, I want to reset my password, so that I can get back into my account.",
         [(T, "Password reset token and email", 3), (T, "Reset password page", 2)]),
        ("Edit my profile", "Aurora", Level.LOW,
         "As a traveller, I want to edit my name, photo and phone number.",
         [(T, "Profile page layout", 3), (T, "Upload and crop a profile photo", 3),
          (B, "Phone number with + is rejected", 1)]),
    ]),
    ("Search and filters", "Aurora", "Find hotels and apartments by place, dates and price.", [
        ("Search by city and dates", "Aurora", Level.HIGH,
         "As a traveller, I want to search by city and dates, so that I only see free places.",
         [(T, "Search API with availability", 5), (T, "Search bar with date picker", 3),
          (T, "Results list with paging", 3)]),
        ("Filter results by price and rating", "Aurora", Level.MEDIUM,
         "As a traveller, I want to filter by price and rating, so that I find what fits my budget.",
         [(T, "Price range slider", 2), (T, "Rating and amenities filters", 3),
          (B, "Filters reset when going back to the results", 2)]),
        ("Show results on a map", "Aurora", Level.MEDIUM,
         "As a traveller, I want to see the results on a map, so that I know where they are.",
         [(T, "Map view with price markers", 5), (T, "Sync the map with the list", 3)]),
        ("Faster search results", "Nebula", Level.HIGH,
         "As a traveller, I want results in under a second, so that searching doesn't feel slow.",
         [(T, "Add database indexes for the search", 2), (T, "Cache popular searches", 3),
          (B, "Search times out for big cities", 3)]),
    ]),
    ("Booking flow", "Aurora", "Choose a room, book it and manage the booking.", [
        ("Choose a room", "Aurora", Level.HIGH,
         "As a traveller, I want to compare the rooms of a hotel, so that I pick the right one.",
         [(T, "Hotel page with photo gallery", 3), (T, "Room list with prices per night", 3)]),
        ("Book a room", "Nebula", Level.HIGH,
         "As a traveller, I want to book a room, so that it is reserved for my dates.",
         [(T, "Booking API that holds the room for 15 minutes", 5), (T, "Guest details form", 3),
          (T, "Booking summary page", 2), (B, "Two people can book the last room at once", 5)]),
        ("Cancel a booking", "Nebula", Level.MEDIUM,
         "As a traveller, I want to cancel a booking, so that I don't pay for a trip I don't take.",
         [(T, "Cancellation rules per hotel", 3), (T, "Cancel button with confirmation", 2)]),
        ("See my trips", "Aurora", Level.MEDIUM,
         "As a traveller, I want a list of my past and upcoming trips.",
         [(T, "My trips page", 3), (T, "Download the booking as PDF", 2)]),
    ]),
    ("Payments", "Nebula", "Pay by card, get receipts and refunds.", [
        ("Pay by card", "Nebula", Level.HIGH,
         "As a traveller, I want to pay by card, so that my booking is confirmed.",
         [(T, "Integrate the payment provider", 5), (T, "Card form with 3-D Secure", 3),
          (B, "Payment page breaks on small screens", 2)]),
        ("Email receipt after payment", "Nebula", Level.MEDIUM,
         "As a traveller, I want a receipt by email, so that I have proof of payment.",
         [(T, "Receipt email template", 2), (T, "Send the receipt after a successful payment", 2)]),
        ("Refund a cancelled booking", "Nebula", Level.MEDIUM,
         "As a traveller, I want my money back when I cancel in time.",
         [(T, "Refund through the payment provider", 3), (T, "Show the refund status in my trips", 2)]),
        ("Pay in several currencies", "Nebula", Level.LOW,
         "As a traveller, I want to pay in my own currency.",
         [(T, "Currency conversion service", 3), (T, "Currency selector", 2)]),
    ]),
    ("Reviews and ratings", "Aurora", "Let travellers rate and review their stays.", [
        ("Write a review after the stay", "Aurora", Level.MEDIUM,
         "As a traveller, I want to review a hotel after my stay, so that others know what to expect.",
         [(T, "Review form with stars", 3), (T, "Only allow reviews after check-out", 2)]),
        ("Read reviews on the hotel page", "Aurora", Level.MEDIUM,
         "As a traveller, I want to read reviews, so that I can trust the hotel.",
         [(T, "Reviews list with sorting", 3), (B, "Average rating is rounded wrongly", 1)]),
        ("Report an inappropriate review", "Aurora", Level.LOW,
         "As a traveller, I want to report a fake or rude review.",
         [(T, "Report button and reasons", 2), (T, "Moderation queue for admins", 3)]),
    ]),
    ("Notifications", "Quasar", "Emails and push notifications about bookings.", [
        ("Booking confirmation email", "Nebula", Level.HIGH,
         "As a traveller, I want an email when my booking is confirmed.",
         [(T, "Confirmation email template", 2), (T, "Send it from a background job", 3)]),
        ("Push reminder before the trip", "Quasar", Level.MEDIUM,
         "As a traveller, I want a reminder the day before my trip.",
         [(T, "Push notification service", 3), (T, "Schedule reminders a day before check-in", 2)]),
        ("Choose which notifications I get", "Quasar", Level.LOW,
         "As a traveller, I want to turn notifications on and off.",
         [(T, "Notification settings screen", 2), (T, "Respect the settings when sending", 2)]),
    ]),
    ("Mobile app", "Quasar", "The TripNest app for iOS and Android.", [
        ("Search and book from the app", "Quasar", Level.HIGH,
         "As a traveller, I want to search and book on my phone.",
         [(T, "Search screen", 5), (T, "Booking screens", 5), (B, "Keyboard hides the guest form", 2)]),
        ("Offline access to my bookings", "Quasar", Level.MEDIUM,
         "As a traveller, I want to see my booking without internet, so that I can show it at the hotel.",
         [(T, "Store bookings on the device", 3), (T, "Offline banner", 1)]),
        ("Log in with Face ID or fingerprint", "Quasar", Level.LOW,
         "As a traveller, I want to log in with my face or fingerprint.",
         [(T, "Biometric login", 3), (B, "App crashes when biometrics are turned off", 2)]),
        ("Dark mode in the app", "Quasar", Level.LOW,
         "As a traveller, I want a dark mode, so that the app is easier on my eyes at night.",
         [(T, "Dark colour theme", 3), (T, "Follow the system setting", 1)]),
    ]),
    ("Admin dashboard", "Aurora", "Tools for the TripNest team to manage hotels and bookings.", [
        ("Manage hotels and rooms", "Aurora", Level.MEDIUM,
         "As an admin, I want to add and edit hotels and rooms.",
         [(T, "Hotel editor", 5), (T, "Room prices calendar", 5)]),
        ("Bookings overview for admins", "Aurora", Level.MEDIUM,
         "As an admin, I want to see and search all bookings.",
         [(T, "Bookings table with filters", 3), (T, "Export bookings to CSV", 2)]),
        ("Revenue report", "Nebula", Level.LOW,
         "As an admin, I want a monthly revenue report.",
         [(T, "Revenue per month API", 3), (T, "Revenue chart", 3)]),
    ]),
    ("Performance and reliability", "Pulsar", "Testing, monitoring and safe releases.", [
        ("Automated end-to-end tests", "Pulsar", Level.HIGH,
         "As a team, we want end-to-end tests for booking and payment, so that releases don't break them.",
         [(T, "Set up the end-to-end test runner", 3), (T, "Booking flow tests", 3),
          (T, "Payment flow tests", 3)]),
        ("Monitoring and alerts", "Pulsar", Level.MEDIUM,
         "As a team, we want alerts when the site is slow or down.",
         [(T, "Uptime and response time dashboards", 3), (T, "Alerts to the on-call channel", 2)]),
        ("Staging environment", "Pulsar", Level.MEDIUM,
         "As a team, we want a staging environment, so that we can test before going live.",
         [(T, "Deploy pipeline to staging", 5), (T, "Seed staging with test data", 2)]),
        ("Load testing before the launch", "Pulsar", Level.MEDIUM,
         "As a team, we want to know how many users we can handle.",
         [(T, "Load test scripts", 3), (B, "Database connections run out under load", 3)]),
    ]),
    ("Loyalty programme", "Nebula", "Points and rewards for frequent travellers.", [
        ("Collect points for bookings", "Nebula", Level.LOW,
         "As a traveller, I want points for each booking, so that travelling more pays off.",
         [(T, "Points ledger", 3), (T, "Show points in my profile", 2)]),
        ("Use points for a discount", "Nebula", Level.LOW,
         "As a traveller, I want to pay part of a booking with points.", []),
        ("Member-only prices", "Aurora", Level.LOW,
         "As a member, I want special prices on some hotels.", []),
    ]),
]

# Story points use these sizes; tasks and bugs use smaller ones (1-5).
STORY_SIZES = [3, 5, 8, 13, 20]

# Where the stories go, in catalog order. "P0".."P2" are the finished sprints
# (oldest first), "A" the active one, "N1"/"N2" the planned ones, None the
# product backlog. A tuple means the story didn't finish: (start, *where it
# ended up), e.g. ("P1", "P2", "A") started in P1, wasn't finished in P1 nor
# P2 and is now in the active sprint.
PLAN = [
    "P0", "P0", "P1", ("P2", "A"),          # accounts
    "P0", ("P0", "P1"), "A", "P2",           # search
    "P1", ("P1", "P2", "A"), "A", "N1",      # booking
    "P1", "P2", "A", None,                   # payments
    "A", ("P2", None), "N1",                 # reviews
    "P2", "A", "N2",                         # notifications
    "A", "A", "N1", None,                    # mobile
    "A", "A", "N2",                          # admin
    "P0", "P2", "A", "A",                    # reliability
    None, None, None,                        # loyalty
]

# extra tickets without a story, so the backlog and sprints look lived in
LOOSE = [
    (B, "Wrong currency symbol in the booking summary", "Aurora", Level.MEDIUM, "A", 1),
    (B, "Hotel photos load slowly on 3G", "Quasar", Level.MEDIUM, "A", 2),
    (T, "Upgrade Django and the frontend dependencies", "Nebula", Level.LOW, "N1", 2),
    (B, "Timezone of the check-in time is wrong", "Nebula", Level.HIGH, "P2", 2),
    (T, "Write the API documentation", None, Level.LOW, None, 3),
    (B, "Cookie banner covers the Book button", None, Level.MEDIUM, None, 1),
    (T, "Accessibility check of the booking flow", "Pulsar", Level.MEDIUM, None, 3),
    (T, "Translate the site to German", None, Level.LOW, None, 5),
    (B, "Date picker shows Sunday as the first day", "Aurora", Level.LOW, "A", 1),
    (T, "Rate limit the login endpoint", "Nebula", Level.HIGH, "A", 3),
    (B, "Booking list is empty after a token refresh", "Quasar", Level.HIGH, "A", 3),
    (T, "Nightly database backup job", "Pulsar", Level.MEDIUM, "A", 3),
    (T, "Split the frontend bundle by page", "Aurora", Level.LOW, "N1", 3),
    (T, "Retry failed emails", "Nebula", Level.MEDIUM, "N1", 2),
    (B, "Map pins overlap when zoomed out", "Aurora", Level.LOW, None, 2),
]


assert len(PLAN) == sum(len(stories) for *_, stories in CATALOG)


def is_demo_user():
    return Q(email__iendswith=f"@{EMAIL_DOMAIN}")


def demo_users():
    return get_user_model().objects.filter(is_demo_user())


def demo_teams():
    return Team.objects.filter(name__in=TEAMS, description__in=[t[0] for t in TEAMS.values()])


def demo_tickets():
    return Ticket.objects.filter(created_by__in=demo_users())


def demo_data_exists():
    return demo_users().exists()


def sprint_slots(today):
    """The two-week periods around today, oldest first."""
    current = (today - SPRINT_ANCHOR).days // SPRINT_DAYS
    slots = []
    for index in range(current - SPRINTS_BEFORE, current + SPRINTS_AFTER + 1):
        start = SPRINT_ANCHOR + timedelta(days=index * SPRINT_DAYS)
        slots.append((index + 1, start, start + timedelta(days=SPRINT_DAYS - 1)))
    return slots


def sprint_name(number):
    """Sprint 1 is the fixed one; the ones before it get 0 and kick-off names."""
    if number >= 0:
        return f"Sprint {number}"
    return "Kick-off sprint" if number == -1 else f"Kick-off sprint {-number}"


@transaction.atomic
def delete_demo_data():
    """Delete everything seed_demo_data created, and nothing else."""
    tickets = demo_tickets()
    # someone's own ticket under an example story stays, without the parent
    Ticket.objects.filter(parent__in=tickets).exclude(pk__in=tickets).update(parent=None)
    # children first: a parent can't be deleted while it has children
    while tickets.exists():
        tickets.filter(children__isnull=True).delete()
    teams = list(demo_teams())
    for team in teams:
        team.delete()
    demo_users().delete()
    # sprints the seed created and that nothing else uses now
    Sprint.objects.filter(
        goal__in=SPRINT_GOALS,
        tickets__isnull=True,
        team_sprints__isnull=True,
        team_memberships__isnull=True,
    ).delete()


@transaction.atomic
def create_demo_data(today):
    """Create the example data. Returns a dict with what was created."""
    rng = random.Random(29)
    User = get_user_model()
    active_version = Version.objects.filter(is_current=True).first()
    if active_version is None:
        raise RuntimeError("Demo BUG tickets require an active product version.")

    users = {}
    for username, first, last, role in PEOPLE:
        users[username] = User.objects.create(
            username=username,
            first_name=first,
            last_name=last,
            email=f"{username}@{EMAIL_DOMAIN}",
            role=role,
            password=make_password(None),
        )
    # Tickets are written by the Scrum Master of their team, so they can be
    # told apart from everyone else's tickets (see demo_tickets).
    def author_for(team_name):
        return users[TEAMS[team_name or "Aurora"][1]]

    teams = {
        name: Team.objects.create(name=name, description=description)
        for name, (description, _, _) in TEAMS.items()
    }

    # sprints: reuse the ones with the same dates, skip slots that overlap others
    sprints = {}
    labels = [f"P{i}" for i in range(SPRINTS_BEFORE)] + ["A"] + [
        f"N{i + 1}" for i in range(SPRINTS_AFTER)
    ]
    for label, (number, start, end), goal in zip(labels, sprint_slots(today), SPRINT_GOALS):
        same = Sprint.objects.filter(start_date=start, end_date=end).first()
        if same:
            sprints[label] = same
            continue
        overlapping = Sprint.objects.filter(start_date__lte=end, end_date__gte=start).exists()
        if not overlapping:
            sprints[label] = Sprint.objects.create(
                name=sprint_name(number), start_date=start, end_date=end, goal=goal
            )
    order = [label for label in labels if label in sprints]

    # teams, members and capacities in every sprint
    members = {}  # (label, team name) -> [users]
    for label in order:
        sprint = sprints[label]
        moved = labels.index(label) >= labels.index("A")
        for name, team in teams.items():
            TeamSprint.objects.create(team=team, sprint=sprint)
            _, master, developers = TEAMS[name]
            people = [master] + developers
            if moved and TEAM_CHANGE[0] in people:
                people.remove(TEAM_CHANGE[0])
            if moved and name == TEAM_CHANGE[1]:
                people.append(TEAM_CHANGE[0])
            for username in people:
                TeamMembership.objects.create(
                    sprint=sprint,
                    team=team,
                    user=users[username],
                    role=(
                        TeamMembership.Role.SCRUM_MASTER
                        if username == master
                        else TeamMembership.Role.DEVELOPER
                    ),
                )
            members[label, name] = [users[username] for username in people]
    # default teams for new sprints (David is in his new team by now)
    for name, team in teams.items():
        for username in [TEAMS[name][1]] + TEAMS[name][2]:
            users[username].default_team = team
    users[TEAM_CHANGE[0]].default_team = teams[TEAM_CHANGE[1]]
    for user in users.values():
        if user.default_team_id:
            user.save(update_fields=["default_team"])
    # the EM refined a few capacities
    for label, name, points in (("A", "Nebula", 70), ("A", "Pulsar", 75), ("N1", "Aurora", 85)):
        if label in sprints:
            TeamSprintCapacity.objects.create(
                team=teams[name], sprint=sprints[label], refined_points=points
            )

    # absences in the active and planned sprints
    if "A" in sprints:
        active = sprints["A"].start_date
        for username, offset, days, reason, hours in (
            ("jonas.weber", 2, 5, "Holiday", None),
            ("priya.sharma", 7, 1, "Doctor's appointment", 4),
            ("mateo.garcia", 0, 3, "Sick leave", None),
            ("anna.kowalska", 9, 2, "Conference", None),
            ("tomas.novak", 14, 10, "Christmas holiday", None),
            ("noor.khan", 16, 4, "Holiday", None),
            ("ines.costa", 21, 1, "Moving house", None),
            ("oliver.smith", 24, 1, "Training", 3),
        ):
            Absence.objects.create(
                user=users[username],
                start_date=active + timedelta(days=offset),
                end_date=active + timedelta(days=offset + days - 1),
                reason=reason,
                hours=hours,
            )

    # tickets
    priority = (Ticket.objects.aggregate(top=Max("priority"))["top"] or 0)
    stats = {"tickets": 0, "moved": 0}

    def where(label):
        """The sprint for a plan label, or None (backlog or a missing slot)."""
        return sprints.get(label) if label else None

    def is_finished(label):
        return label is not None and label.startswith("P") and label in sprints

    def team_devs(label, team_name):
        if team_name is None:
            return []
        if label and (label, team_name) in members:
            return members[label, team_name]
        return [users[u] for u in [TEAMS[team_name][1]] + TEAMS[team_name][2]]

    def make(ticket_type, title, team_name, level, label, status, points=None,
             parent=None, description="", author=None, extra_teams=()):
        nonlocal priority
        priority += 1
        ticket = Ticket.objects.create(
            type=ticket_type,
            title=title,
            description=description,
            estimate_points=points,
            priority=priority,
            priority_level=level,
            status=status,
            parent=parent,
            sprint=where(label),
            created_by=author or author_for(team_name),
            found_in=active_version if ticket_type == Type.BUG else None,
        )
        names = ([team_name] if team_name else []) + list(extra_teams)
        ticket.teams.set([teams[n] for n in names])
        devs = team_devs(label, team_name)
        if devs and label is not None and ticket_type != Type.EPIC:
            count = 2 if rng.random() < 0.2 else 1
            ticket.assignees.set(rng.sample(devs, min(count, len(devs))))
        stats["tickets"] += 1
        return ticket

    def active_status():
        # the order matters with the fixed seed: like this every team has
        # tickets in all columns and only Aurora has too many running (PB-27)
        return rng.choice(
            [Status.TODO, Status.DONE, Status.TODO, Status.DONE, Status.DONE,
             Status.WAITING_FOR_QA, Status.IN_PROGRESS, Status.WAITING_FOR_QA, Status.IN_QA]
        )

    flow = list(Status.values)  # TODO ... DONE, in the order work goes

    def carry(ticket, path):
        """Write the history of a ticket that wasn't finished in the
        finished sprints of path, then put it where it ended up. Its status
        at the end of each sprint only goes forward and never past the
        status it has now."""
        top = min(flow.index(ticket.status), flow.index(Status.IN_QA))
        level = rng.randint(0, top)
        for label in path[:-1]:
            if label in sprints and is_finished(label):
                history = SprintHistory.objects.create(
                    ticket=ticket, sprint=sprints[label], status=flow[level]
                )
                history.teams.set(ticket.teams.all())
                level = min(top, level + rng.randint(0, 1))
        ticket.sprint = where(path[-1])
        ticket.save(update_fields=["sprint"])
        stats["moved"] += 1

    def status_of_story(statuses):
        """A story is done when all its tasks are, and in progress as soon
        as one of them has started."""
        if not statuses:
            return Status.TODO
        least = min(statuses, key=flow.index)
        if least == Status.TODO and any(s != Status.TODO for s in statuses):
            return Status.IN_PROGRESS
        return least

    plan = iter(PLAN)
    for epic_title, epic_team, epic_description, stories in CATALOG:
        epic = make(Type.EPIC, epic_title, epic_team, Level.MEDIUM, None, Status.TODO,
                    description=epic_description)
        epic_statuses = []
        for story_title, team_name, level, description, tasks in stories:
            spot = next(plan)
            path = list(spot) if isinstance(spot, tuple) else [spot]
            start, end = path[0], path[-1]
            if start is not None and start not in sprints:
                start = end = None  # the slot doesn't exist here: backlog
                path = [None]
            elif end is not None and end not in sprints:
                path[-1] = end = None  # where it ended up doesn't exist here
            carried = len(path) > 1
            qa = ["Pulsar"] if team_name != "Pulsar" and rng.random() < 0.15 else []

            if is_finished(start) and not carried:
                story_status = Status.DONE
            elif end == "A":
                story_status = Status.IN_PROGRESS
            elif carried:
                story_status = Status.IN_PROGRESS
            else:
                story_status = Status.TODO
            # a story is the bigger item: more points than its tasks together
            work = sum(p for _, _, p in tasks)
            story_points = next(
                (p for p in STORY_SIZES if p > work), STORY_SIZES[-1]
            ) if tasks else rng.choice([5, 8, 13])
            story = make(Type.STORY, story_title, team_name, level, start, story_status,
                         points=story_points, parent=epic,
                         description=description, extra_teams=qa)

            task_statuses = []
            for position, (task_type, task_title, points) in enumerate(tasks):
                author = rng.choice(team_devs(None, team_name))
                if is_finished(start) and not carried:
                    status = Status.DONE
                elif carried:
                    # the first tasks were done in time, the rest moved on;
                    # a story that went back to the backlog was never started
                    done_in_time = end is not None and position < len(tasks) // 2
                    status = Status.DONE if done_in_time else None
                elif end == "A":
                    status = active_status()
                else:
                    status = Status.TODO
                if status is None:
                    if is_finished(end):
                        final_status = Status.DONE  # finished in a later sprint
                    elif end == "A":
                        final_status = active_status()
                    else:
                        final_status = Status.TODO
                    task = make(task_type, task_title, team_name, level, start, final_status,
                                points=points, parent=story, author=author)
                    carry(task, path)
                    task_statuses.append(final_status)
                else:
                    make(task_type, task_title, team_name, level, start, status,
                         points=points, parent=story, author=author)
                    task_statuses.append(status)

            if carried:
                story.status = status_of_story(task_statuses)
                story.save(update_fields=["status"])
                carry(story, path)
            elif end == "A" and task_statuses:
                story.status = status_of_story(task_statuses)
                story.save(update_fields=["status"])
            epic_statuses.append(story.status)

        # an epic with started stories is in the active sprint, the others stay
        # in the backlog. It has no points: its stories already count them.
        if "A" in sprints and any(s != Status.TODO for s in epic_statuses):
            done = all(s == Status.DONE for s in epic_statuses)
            epic.status = Status.DONE if done else Status.IN_PROGRESS
            epic.sprint = sprints["A"]
            epic.save(update_fields=["status", "sprint"])

    for ticket_type, title, team_name, level, label, points in LOOSE:
        if label is not None and label not in sprints:
            label = None
        if is_finished(label):
            status = Status.DONE
        elif label == "A":
            status = active_status()
        else:
            status = Status.TODO
        author = rng.choice(team_devs(None, team_name)) if team_name else None
        make(ticket_type, title, team_name, level, label, status, points=points, author=author)

    # the app sets this when a ticket is moved to Done
    demo_tickets().filter(status=Status.DONE).update(completed_in_version=active_version)

    return {
        "users": len(users),
        "teams": len(teams),
        "sprints": len(order),
        "tickets": stats["tickets"],
        "moved": stats["moved"],
    }
