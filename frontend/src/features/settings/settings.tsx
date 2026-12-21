import { useEffect, useState, type KeyboardEvent } from "react";

import Button from "../../components/button/Button";
import Modal from "../../components/modal/Modal";
import { CloseIcon, SearchIcon, TrashIcon } from "../../components/icons/Icons";
import {
    createProductVersion,
    deleteProductVersion,
    getProductVersions,
    updateProductVersion,
} from "./settingsApi";
import type { ProductVersion, ProductVersionInput } from "./settingsTypes";
import VersionModal from "./components/versionModal/versionModal";
import styles from "./settings.module.css";

type ModalMode = "create" | "edit" | "view";

function formatDate(date: string) {
    const [year, month, day] = date.split("-");
    return year && month && day ? `${day}/${month}/${year}` : date;
}

export default function Settings() {
    const [versions, setVersions] = useState<ProductVersion[]>([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [dateFilter, setDateFilter] = useState("");
    const [selectedVersion, setSelectedVersion] = useState<ProductVersion | null>(null);
    const [modalMode, setModalMode] = useState<ModalMode>("view");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [deleteVersion, setDeleteVersion] = useState<ProductVersion | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [actionError, setActionError] = useState("");
    const [loadError, setLoadError] = useState("");

    const loadVersions = async () => {
        setLoadError("");
        try {
            setVersions(await getProductVersions());
        } catch (error) {
            setLoadError(error instanceof Error ? error.message : "Failed to load product versions.");
        }
    };

    useEffect(() => {
        void loadVersions();
    }, []);

    const openCreate = () => {
        setSelectedVersion(null);
        setModalMode("create");
        setIsModalOpen(true);
    };

    const openView = (version: ProductVersion) => {
        setSelectedVersion(version);
        setModalMode("view");
        setIsModalOpen(true);
    };

    const openEdit = (version: ProductVersion) => {
        setSelectedVersion(version);
        setModalMode("edit");
        setIsModalOpen(true);
    };

    const handleSave = async (input: ProductVersionInput) => {
        if (modalMode === "create") {
            await createProductVersion(input);
        } else if (selectedVersion) {
            await updateProductVersion(selectedVersion.id, input);
        }
        setIsModalOpen(false);
        await loadVersions();
    };

    const handleDelete = async () => {
        if (!deleteVersion || isDeleting) return;
        setIsDeleting(true);
        setActionError("");
        try {
            await deleteProductVersion(deleteVersion.id);
            setDeleteVersion(null);
            await loadVersions();
        } catch (error) {
            setActionError(error instanceof Error ? error.message : "Failed to delete product version.");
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

    const filteredVersions = versions.filter((version) => {
        const matchesSearch = version.name.toLowerCase().includes(searchTerm.trim().toLowerCase());
        const matchesStatus = !statusFilter || version.status === statusFilter;
        const matchesDate = !dateFilter
            || (dateFilter === "upcoming"
                ? version.startDate >= new Date().toISOString().slice(0, 10)
                : version.endDate < new Date().toISOString().slice(0, 10));
        return matchesSearch && matchesStatus && matchesDate;
    });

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
                    <Button type="button" onClick={openCreate}>
                        + Create Version
                    </Button>
                </div>

                <div className={styles.toolbar}>
                    <div className={styles.searchContainer}>
                        <SearchIcon size={16} aria-hidden="true" />
                        <input
                            type="text"
                            className={styles.searchInput}
                            placeholder="Search version"
                            aria-label="Search version"
                            value={searchTerm}
                            onChange={(event) => setSearchTerm(event.target.value)}
                        />
                        {searchTerm && (
                            <Button
                                type="button"
                                variant="secondary"
                                className={styles.clearSearchButton}
                                aria-label="Clear search"
                                onClick={() => setSearchTerm("")}
                            >
                                <CloseIcon size={14} />
                            </Button>
                        )}
                    </div>

                    <div className={styles.filterGroup}>
                        <label htmlFor="status-filter">Status</label>
                        <select
                            id="status-filter"
                            value={statusFilter}
                            onChange={(event) => setStatusFilter(event.target.value)}
                        >
                            <option value="">All statuses</option>
                            <option value="active">Active</option>
                            <option value="not active">Inactive</option>
                        </select>
                    </div>

                    <div className={styles.filterGroup}>
                        <label htmlFor="date-filter">Date</label>
                        <select
                            id="date-filter"
                            value={dateFilter}
                            onChange={(event) => setDateFilter(event.target.value)}
                        >
                            <option value="">All dates</option>
                            <option value="upcoming">Upcoming</option>
                            <option value="past">Past</option>
                        </select>
                    </div>
                </div>

                {loadError && <small className={styles.error} role="alert">{loadError}</small>}

                <div className={styles.tableContainer}>
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th scope="col">NAME</th>
                                <th scope="col">START DATE</th>
                                <th scope="col">END DATE</th>
                                <th scope="col">STATUS</th>
                                <th scope="col" className={styles.actionsCell}>ACTIONS</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredVersions.map((version) => (
                                <tr
                                    key={version.id}
                                    tabIndex={0}
                                    aria-label={`View ${version.name}`}
                                    onClick={() => openView(version)}
                                    onKeyDown={(event) => handleRowKeyDown(event, version)}
                                >
                                    <td>{version.name}</td>
                                    <td>{formatDate(version.startDate)}</td>
                                    <td>{formatDate(version.endDate)}</td>
                                    <td className={styles.statusCell}>
                                        <span className={`${styles.status} ${version.status === "active" ? styles.active : ""}`}>
                                            {version.status === "active" ? "Active" : "Inactive"}
                                        </span>
                                    </td>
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
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {filteredVersions.length === 0 && (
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
                onEdit={() => selectedVersion && openEdit(selectedVersion)}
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
