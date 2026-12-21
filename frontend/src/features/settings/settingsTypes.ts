export type ProductVersionStatus = "active" | "not active";

export interface ProductVersion {
    id: number;
    name: string;
    startDate: string;
    endDate: string;
    status: ProductVersionStatus;
    description: string;
}

export type ProductVersionInput = Omit<ProductVersion, "id" | "status"> & {
    isActive: boolean;
};
