export interface ProductVersion {
    id: number;
    versionString: string | null;
    name: string;
    isCurrent: boolean;
    startDate: string;
    releaseDate: string | null;
    description?: string;
    createdAt: string;
}

export interface ProductVersionInput {
    name: string;
    startDate: string;
    releaseDate: string;
    isCurrent: boolean;
}
