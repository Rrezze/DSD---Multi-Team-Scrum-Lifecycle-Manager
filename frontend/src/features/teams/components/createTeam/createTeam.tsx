
/**
 * Create Team Modal
 *
 * Allows the Engineering Manager to create a team and select
 * developers who are not currently assigned to another team.
 *
 * The parent component handles API requests and persistence.
 * The shared Modal component handles the dialog overlay and closing.
 */

import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";

import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import Button from "../../../../components/button/Button";
import { ChevronDownIcon, SearchIcon } from "../../../../components/icons/Icons";
import type { User } from "../../../../types/userTypes";
import type { Team } from "../../teamsTypes";

import styles from "./createTeam.module.css";

interface CreateTeamProps {
    isOpen: boolean;
    availableDevelopers: User[];
    existingTeams: Team[];
    onClose: () => void;

    // Sends validated form data to the parent for backend creation.
    onCreate: (teamData: {
        name: string;
        description: string;
        members: User[];
    }) => Promise<void>;
}

export default function CreateTeam({
    isOpen,
    availableDevelopers,
    existingTeams,
    onClose,
    onCreate,
}: CreateTeamProps) {
    const [teamName, setTeamName] = useState("");
    const [description, setDescription] = useState("");
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedMembers, setSelectedMembers] = useState<User[]>([]);
    const [dropdownOpen, setDropdownOpen] = useState(false);

    // The developer list floats over the form (position: fixed), so the
    // form doesn't grow and scroll when it opens. It's placed under the
    // search field, or above it when there isn't enough room below.
    const selectRef = useRef<HTMLDivElement>(null);
    const searchRef = useRef<HTMLDivElement>(null);
    const [dropdownStyle, setDropdownStyle] = useState<CSSProperties>();

    useLayoutEffect(() => {
        if (!dropdownOpen) return;

        const placeDropdown = () => {
            const field = searchRef.current?.getBoundingClientRect();
            if (!field) return;
            const gap = 5;
            const maxHeight = 220;
            const roomBelow = window.innerHeight - field.bottom - gap;
            setDropdownStyle(
                roomBelow >= maxHeight || roomBelow >= field.top
                    ? { top: field.bottom + gap, left: field.left, width: field.width }
                    : {
                        bottom: window.innerHeight - field.top + gap,
                        left: field.left,
                        width: field.width,
                    }
            );
        };

        // It covers the fields and buttons below it, so a click anywhere
        // else closes it.
        const closeOnOutsideClick = (event: MouseEvent) => {
            if (!selectRef.current?.contains(event.target as Node)) {
                setDropdownOpen(false);
            }
        };

        placeDropdown();
        // Follow the field when the form scrolls or the window is resized.
        window.addEventListener("scroll", placeDropdown, true);
        window.addEventListener("resize", placeDropdown);
        document.addEventListener("mousedown", closeOnOutsideClick);
        return () => {
            window.removeEventListener("scroll", placeDropdown, true);
            window.removeEventListener("resize", placeDropdown);
            document.removeEventListener("mousedown", closeOnOutsideClick);
        };
    }, [dropdownOpen]);
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Filter developers by name, email or role.
    const filteredDevelopers = availableDevelopers.filter((user) => {
        const searchValue = searchTerm.trim().toLowerCase();

        return (
            user.name.toLowerCase().includes(searchValue) ||
            user.email.toLowerCase().includes(searchValue) ||
            user.role.toLowerCase().includes(searchValue)
        );
    });

    // Add a developer to the selected members list.
    const handleAddMember = (user: User) => {
        const alreadySelected = selectedMembers.some(
            (member) => member.id === user.id
        );

        if (alreadySelected) return;

        setSelectedMembers((currentMembers) => [...currentMembers, user]);
        setSearchTerm("");
        setDropdownOpen(false);
        setError("");
    };

    // Remove one developer from the selected members list.
    const handleRemoveMember = (userId: number) => {
        setSelectedMembers((currentMembers) =>
            currentMembers.filter((member) => member.id !== userId)
        );
    };

    // Clear all selected developers.
    const handleClearAll = () => {
        setSelectedMembers([]);
    };

    // Generate initials for developer chips.
    const getInitials = (name: string) =>
        name
            .trim()
            .split(/\s+/)
            .map((part) => part[0])
            .slice(0, 2)
            .join("")
            .toUpperCase();

    /**
     * Validate the form and send the team details to the parent.
     *
     * The parent is responsible for creating the team through
     * the backend API and assigning the selected developers.
     */
    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (isSubmitting) return;

        const trimmedName = teamName.trim();

        if (!trimmedName) {
            setError("Please enter a team name.");
            return;
        }

        // Team names must be unique, regardless of letter casing.
        const duplicateName = existingTeams.some(
            (team) =>
                team.name.toLowerCase() === trimmedName.toLowerCase()
        );

        if (duplicateName) {
            setError("A team with this name already exists.");
            return;
        }

        try {
            setIsSubmitting(true);
            setError("");

            // Send form data to the parent for backend persistence.
            await onCreate({
                name: trimmedName,
                description: description.trim(),
                members: selectedMembers,
            });
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Failed to create team. Please try again."
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            labelledBy="create-team-title"
            fixedLayout
            showCloseButton={false}
        >
            <div className={`${styles.createTeamPage} ${modalStyles.content}`}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="create-team-title">Create Team</h2>
                        <p className="form-description">
                            Create a new team and assign existing developers
                        </p>
                    </div>
                </header>

                <form className={styles.form} onSubmit={handleSubmit}>
                    <div className={`${styles.formBody} ${modalStyles.scrollArea}`}>
                    {/* Team name */}
                    <div className={styles.formGroup}>
                        <label htmlFor="team-name">
                            Team Name <span>*</span>
                        </label>

                        <input
                            id="team-name"
                            type="text"
                            name="teamName"
                            autoComplete="off"
                            placeholder="Enter team name"
                            value={teamName}
                            onChange={(event) => {
                                setTeamName(event.target.value);
                                setError("");
                            }}
                            maxLength={80}
                            required
                            disabled={isSubmitting}
                        />
                    </div>

                    {/* Optional team description */}
                    <div className={styles.formGroup}>
                        <label htmlFor="team-description">
                            Description
                        </label>

                        <textarea
                            id="team-description"
                            placeholder="Describe what this team works on..."
                            value={description}
                            onChange={(event) =>
                                setDescription(event.target.value)
                            }
                            rows={3}
                            maxLength={1000}
                            disabled={isSubmitting}
                        />
                    </div>

                    {/* Developer selection */}
                    <div className={styles.formGroup}>
                        <label htmlFor="developer-search">
                            Add Members
                        </label>

                        <div className={styles.developerSelect} ref={selectRef}>
                            <div className={styles.searchWrapper} ref={searchRef}>
                                <SearchIcon className={styles.searchIcon} />

                                <input
                                    id="developer-search"
                                    type="search"
                                    placeholder="Search developers..."
                                    value={searchTerm}
                                    onFocus={() => setDropdownOpen(true)}
                                    onChange={(event) => {
                                        setSearchTerm(event.target.value);
                                        setDropdownOpen(true);
                                    }}
                                    autoComplete="off"
                                    disabled={isSubmitting}
                                />

                                <button
                                    type="button"
                                    className={styles.dropdownButton}
                                    onClick={() =>
                                        setDropdownOpen((open) => !open)
                                    }
                                    aria-label="Toggle developer list"
                                    aria-expanded={dropdownOpen}
                                    disabled={isSubmitting}
                                >
                                    <ChevronDownIcon />
                                </button>
                            </div>

                            {dropdownOpen && (
                                <div
                                    className={styles.dropdownList}
                                    style={dropdownStyle}
                                    role="group"
                                    aria-label="Available developers"
                                >
                                    {filteredDevelopers.filter(
                                        (user) =>
                                            !selectedMembers.some(
                                                (member) =>
                                                    member.id === user.id
                                            )
                                    ).length > 0 ? (
                                        filteredDevelopers
                                            .filter(
                                                (user) =>
                                                    !selectedMembers.some(
                                                        (member) =>
                                                            member.id === user.id
                                                    )
                                            )
                                            .map((user) => (
                                                <button
                                                    key={user.id}
                                                    type="button"
                                                    className={styles.developerOption}
                                                    onClick={() =>
                                                        handleAddMember(user)
                                                    }
                                                    disabled={isSubmitting}
                                                >
                                                    <span className={styles.optionAvatar}>
                                                        {getInitials(user.name)}
                                                    </span>

                                                    <span className={styles.optionInfo}>
                                                        <strong>{user.name}</strong>
                                                        <small>{user.role}</small>
                                                    </span>
                                                </button>
                                            ))
                                    ) : (
                                        <p className={styles.noResults}>
                                            No available developers found.
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Selected developer chips */}
                    <section className={styles.selectedMembers}>
                        <div className={styles.selectedHeader}>
                            <h2>
                                Selected Members ({selectedMembers.length})
                            </h2>

                            {selectedMembers.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleClearAll}
                                    className={styles.clearAllButton}
                                    disabled={isSubmitting}
                                >
                                    Clear All
                                </button>
                            )}
                        </div>

                        {selectedMembers.length > 0 ? (
                            <div className={styles.memberChips}>
                                {selectedMembers.map((user) => (
                                    <div
                                        key={user.id}
                                        className={styles.memberChip}
                                    >
                                        <span className={styles.chipAvatar}>
                                            {getInitials(user.name)}
                                        </span>

                                        <span className={styles.chipName}>
                                            {user.name}
                                        </span>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleRemoveMember(user.id)
                                            }
                                            aria-label={`Remove ${user.name}`}
                                            disabled={isSubmitting}
                                        >
                                            ×
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className={styles.noSelectedMembers}>
                                No developers selected yet.
                            </p>
                        )}
                    </section>

                    {/* Validation and API error feedback */}
                    {error && (
                        <p className={styles.errorMessage} role="alert">
                            {error}
                        </p>
                    )}

                    </div>

                    <footer className={`${styles.formActions} ${modalStyles.footer}`}>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={onClose}
                            disabled={isSubmitting}
                        >
                            Cancel
                        </Button>

                        <Button
                            type="submit"
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? "Creating..." : "Create Team"}
                        </Button>
                    </footer>
                </form>
            </div>
        </Modal>
    );
}
