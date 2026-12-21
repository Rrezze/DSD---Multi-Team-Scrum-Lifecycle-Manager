export interface ProductVersion {
    id: number;
    versionString: string | null;
    name: string;
    isCurrent: boolean;
    startDate: string;
    endDate: string;
    createdAt: string;
}

export interface ProductVersionInput {
    name: string;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
}
