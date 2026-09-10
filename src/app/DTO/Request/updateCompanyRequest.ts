export interface UpdateCompanyRequest {
    companyType: string;
    taxCode: string;
    name: string;
    tradeName: string;
    tradeNameSameAsRegisteredName: boolean;
    tradeLicenseUrl: string;
    website: string;
    noWebsite: boolean;
    activityFieldCodes: string[];
    mainActivityCode: string;
    market: string;
    targetCustomers: string;
    phone: string;
    address: {
        id: number | null;
        detailAddress: string;
        provinceCode: number | null;
        wardCode: number | null;
        longitude: number | null;
        latitude: number | null;
    };
    logoUrl: string;
    noLogo: boolean;
    description: string;
    employeeBenefits: string;
    imageUrls: string[];
}
