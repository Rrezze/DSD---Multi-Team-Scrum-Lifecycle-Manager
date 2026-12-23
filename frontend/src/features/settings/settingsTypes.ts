export interface ProductVersion {
    id: number;
    name: string;
    isCurrent: boolean;
    startDate: string;
    releaseDate: string | null;
    description: string;
    createdAt: string;
}

export interface ProductVersionInput {
    name: string;
    description: string;
    startDate: string;
    releaseDate: string;
    isCurrent: boolean;
}
