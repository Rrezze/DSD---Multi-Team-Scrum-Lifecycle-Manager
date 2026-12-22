import { useEffect, useState, type KeyboardEvent } from "react";

import Button from "../../components/button/Button";
import Dropdown from "../../components/dropdown/dropdown";
import Modal from "../../components/modal/Modal";
import { CloseIcon, SearchIcon, TrashIcon } from "../../components/icons/Icons";
import {
    createProductVersion,
    deleteProductVersion,
    getProductVersion,
    getProductVersions,
    updateProductVersion,
    type ProductVersionFilters,
} from "./settingsApi";
import type { ProductVersion, ProductVersionInput } from "./settingsTypes";
import { useAuth } from "../authentication/authContext";
import VersionModal from "./components/versionModal/versionModal";
import styles from "./settings.module.css";

type ModalMode = "create" | "edit" | "view";

const statusFilterOptions = [
    { value: "active", label: "Active" },
    { value: "inactive", label: "Inactive" },
];

interface VersionFilterState {
    searchTerm: string;
    statusFilters: string[];
    startDate: string;
    releaseDate: string;
}

function formatDate(date: string) {
    const [year, month, day] = date.split("-");
    return year && month && day ? `${day}/${month}/${year}` : date;
}

export default function Settings() {
    const { user } = useAuth();
    const canManageVersions = user?.role === "PRODUCT_OWNER";
    const [versions, setVersions] = useState<ProductVersion[]>([]);
    const [filters, setFilters] = useState<VersionFilterState>({
        searchTerm: "",
        statusFilters: [],
        startDate: "",
        releaseDate: "",
    });
    const [selectedVersion, setSelectedVersion] = useState<ProductVersion | null>(null);
    const [modalMode, setModalMode] = useState<ModalMode>("view");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [deleteVersion, setDeleteVersion] = useState<ProductVersion | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [actionError, setActionError] = useState("");
    const [loadError, setLoadError] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);

    const hasCompleteDateRange = Boolean(filters.startDate && filters.releaseDate);
    const dateRangeIsInvalid = Boolean(
        hasCompleteDateRange && filters.releaseDate < filters.startDate
    );
    const hasDateRange = Boolean(filters.startDate || filters.releaseDate);

    useEffect(() => {
        let isCurrentRequest = true;
        setIsLoading(true);
        setLoadError("");

        if (dateRangeIsInvalid) {
            setVersions([]);
            setIsLoading(false);
            return () => {
                isCurrentRequest = false;
            };
        }

        const selectedStatus = filters.statusFilters.length === 1
            ? filters.statusFilters[0]
            : undefined;
        const status = selectedStatus === "active" || selectedStatus === "inactive"
            ? selectedStatus
            : undefined;
        const apiFilters: ProductVersionFilters = {
            name: filters.searchTerm.trim() || undefined,
            status,
            startDate: filters.startDate || undefined,
            endDate: filters.releaseDate || undefined,
        };

        void getProductVersions(apiFilters)
            .then((loadedVersions) => {
                if (isCurrentRequest) setVersions(loadedVersions);
            })
            .catch((error: unknown) => {
                if (isCurrentRequest) {
                    setLoadError(
                        error instanceof Error
                            ? error.message
                            : "Failed to load product versions."
                    );
                }
            })
            .finally(() => {
                if (isCurrentRequest) setIsLoading(false);
            });

        return () => {
            isCurrentRequest = false;
        };
    }, [dateRangeIsInvalid, filters, hasCompleteDateRange, refreshKey]);

    const openCreate = () => {
        setSelectedVersion(null);
        setModalMode("create");
        setIsModalOpen(true);
        setLoadError("");
    };

    const openView = (version: ProductVersion) => {
        setSelectedVersion(version);
        setModalMode("view");
        setIsModalOpen(true);
        setLoadError("");
        void getProductVersion(version.id)
            .then((details) => {
                setSelectedVersion((current) =>
                    current?.id === version.id ? details : current
                );
            })
            .catch((error: unknown) => {
                setLoadError(error instanceof Error ? error.message : "Failed to load product version.");
            });
    };

    const openEdit = (version: ProductVersion) => {
        setSelectedVersion(version);
        setModalMode("edit");
        setIsModalOpen(true);
        setLoadError("");
    };

    const handleSave = async (input: ProductVersionInput) => {
        if (modalMode === "create") {
            await createProductVersion(input);
        } else if (selectedVersion) {
            await updateProductVersion(selectedVersion.id, input);
        }
        setIsModalOpen(false);
        setRefreshKey((current) => current + 1);
    };

    const handleDelete = async () => {
        if (!deleteVersion || isDeleting) return;
        setIsDeleting(true);
        setActionError("");
        try {
            await deleteProductVersion(deleteVersion.id);
            setDeleteVersion(null);
            setRefreshKey((current) => current + 1);
        } catch (error) {
            const message = error instanceof Error ? error.message : "";
            setActionError(
                message && message !== "Unable to complete the request."
                    ? message
                    : "This product version cannot be deleted while it is current or used by a ticket."
            );
        } finally {
            setIsDeleting(false);
        }
    };

    const handleRowKeyDown = (
        event: KeyboardEvent<HTMLTableRowElement>,
        version: ProductVersion
    ) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openView(version);
        }
    };

    const displayedVersions = dateRangeIsInvalid ? [] : versions;
    const sortedVersions = [...displayedVersions].sort((first, second) =>
        first.startDate.localeCompare(second.startDate)
    );

    return (
        <main className={styles.page}>
            <div className={styles.pageHeader}>
                <div className="page-title">
                    <h1>Settings</h1>
                </div>
            </div>

            <section className={styles.section} aria-labelledby="product-version-title">
                <div className={styles.sectionHeader}>
                    <h2 id="product-version-title">Product Version</h2>
                    {canManageVersions && (
                        <Button type="button" onClick={openCreate}>
                            + Create Version
                        </Button>
                    )}
                </div>

                <div className={styles.toolbar}>
                    <div className={styles.searchContainer}>
                        <SearchIcon size={16} aria-hidden="true" />
                        <input
                            type="text"
                            className={styles.searchInput}
                            placeholder="Search version"
                            aria-label="Search version"
                            value={filters.searchTerm}
                            onChange={(event) =>
                                setFilters((current) => ({
                                    ...current,
                                    searchTerm: event.target.value,
                                }))
                            }
                        />
                        {filters.searchTerm && (
                            <Button
                                type="button"
                                variant="secondary"
                                className={styles.clearSearchButton}
                                aria-label="Clear search"
                                onClick={() =>
                                    setFilters((current) => ({
                                        ...current,
                                        searchTerm: "",
                                    }))
                                }
                            >
                                <CloseIcon size={14} />
                            </Button>
                        )}
                    </div>

                    <Dropdown
                        multiple={true}
                        label="Status"
                        placeholder="All statuses"
                        options={statusFilterOptions}
                        value={filters.statusFilters}
                        onChange={(statusFilters) =>
                            setFilters((current) => ({ ...current, statusFilters }))
                        }
                        className={styles.filterGroup}
                    />

                    <div className={styles.dateField}>
                        <label htmlFor="version-filter-start-date">Start date</label>
                        <input
                            id="version-filter-start-date"
                            type="date"
                            value={filters.startDate}
                            onChange={(event) =>
                                setFilters((current) => ({
                                    ...current,
                                    startDate: event.target.value,
                                }))
                            }
                        />
                    </div>
                    <div className={styles.dateField}>
                        <label htmlFor="version-filter-release-date">Release date</label>
                        <input
                            id="version-filter-release-date"
                            type="date"
                            value={filters.releaseDate}
                            min={filters.startDate || undefined}
                            onChange={(event) =>
                                setFilters((current) => ({
                                    ...current,
                                    releaseDate: event.target.value,
                                }))
                            }
                            aria-invalid={dateRangeIsInvalid}
                            aria-describedby={dateRangeIsInvalid ? "version-filter-date-error" : undefined}
                        />
                    </div>
                    {hasDateRange && (
                        <div className={styles.dateRangeFooter}>
                            {dateRangeIsInvalid
                                ? (
                                    <small
                                        id="version-filter-date-error"
                                        className={styles.error}
                                        role="alert"
                                    >
                                        Release date must be on or after the start date.
                                    </small>
                                )
                                : <span />}
                            <Button
                                type="button"
                                variant="secondary"
                                className={styles.clearDateRangeButton}
                                onClick={() => {
                                    setFilters((current) => ({
                                        ...current,
                                        startDate: "",
                                        releaseDate: "",
                                    }));
                                }}
                            >
                                Clear date range
                            </Button>
                        </div>
                    )}
                </div>

                {loadError && <small className={styles.error} role="alert">{loadError}</small>}

                <div className={styles.tableContainer}>
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th scope="col">NAME</th>
                                <th scope="col">START DATE</th>
                                <th scope="col">RELEASE DATE</th>
                                <th scope="col">STATUS</th>
                                {canManageVersions && (
                                    <th scope="col" className={styles.actionsCell}>ACTIONS</th>
                                )}
                            </tr>
                        </thead>
                        <tbody>
                            {sortedVersions.map((version) => (
                                <tr
                                    key={version.id}
                                    tabIndex={0}
                                    aria-label={`View ${version.name}`}
                                    onClick={() => openView(version)}
                                    onKeyDown={(event) => handleRowKeyDown(event, version)}
                                >
                                    <td>{version.name}</td>
                                    <td>{formatDate(version.startDate)}</td>
                                    <td>{version.releaseDate ? formatDate(version.releaseDate) : "-"}</td>
                                    <td className={styles.statusCell}>
                                        <span className={`${styles.status} ${version.isCurrent ? styles.active : ""}`}>
                                            {version.isCurrent ? "Active" : "Inactive"}
                                        </span>
                                    </td>
                                    {canManageVersions && (
                                        <td className={styles.actionsCell}>
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                className={styles.deleteButton}
                                                aria-label={`Delete ${version.name}`}
                                                title={`Delete ${version.name}`}
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    setActionError("");
                                                    setDeleteVersion(version);
                                                }}
                                            >
                                                <TrashIcon size={16} />
                                            </Button>
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {isLoading && (
                        <div className={styles.emptyState}>Loading product versions...</div>
                    )}
                    {!isLoading && displayedVersions.length === 0 && (
                        <div className={styles.emptyState}>No product versions match these filters.</div>
                    )}
                </div>
            </section>

            <VersionModal
                mode={modalMode}
                isOpen={isModalOpen}
                version={selectedVersion}
                onClose={() => setIsModalOpen(false)}
                onSave={handleSave}
                onEdit={
                    canManageVersions && selectedVersion
                        ? () => openEdit(selectedVersion)
                        : undefined
                }
                loadError={modalMode === "view" ? loadError : ""}
            />

            <Modal
                isOpen={Boolean(deleteVersion)}
                onClose={() => setDeleteVersion(null)}
                labelledBy="delete-version-title"
                showCloseButton={false}
            >
                <div className={styles.deleteContainer}>
                    <h2 id="delete-version-title">Delete product version</h2>
                    <p>
                        Are you sure you want to delete <strong>{deleteVersion?.name}</strong>?
                    </p>
                    {actionError && <small className={styles.error} role="alert">{actionError}</small>}
                    <div className={styles.deleteFooter}>
                        <Button type="button" variant="secondary" disabled={isDeleting} onClick={() => setDeleteVersion(null)}>
                            Cancel
                        </Button>
                        <Button type="button" variant="danger" disabled={isDeleting} onClick={() => void handleDelete()}>
                            {isDeleting ? "Deleting..." : "Delete"}
                        </Button>
                    </div>
                </div>
            </Modal>
        </main>
    );
}
