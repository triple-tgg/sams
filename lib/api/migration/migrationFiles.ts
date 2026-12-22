/** Shared download helpers for the /migration/*-template and *-export Excel files. */
import axiosConfig from "@/lib/axios.config";
import {
    parseContentDispositionFilename,
    readBlobErrorMessage,
    type TemplateDownload,
} from "@/lib/api/lineMaintenances/aircraftSchedMappingTemplate";

/** Today's local date as YYYY-MM-DD (not UTC). */
export const todayYmd = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const errorMessage = async (error: any, fallback: string) =>
    (await readBlobErrorMessage(error?.response?.data)) ||
    error?.response?.data?.error ||
    error?.response?.data?.message ||
    fallback;

/** GET an Excel template. `fallbackName` is used when Content-Disposition is not readable. */
export const downloadMigrationTemplate = async (url: string, fallbackName: string): Promise<TemplateDownload> => {
    try {
        const response = await axiosConfig.get(url, { responseType: "blob", timeout: 60000 });
        return {
            blob: response.data as Blob,
            fileName: parseContentDispositionFilename(response.headers?.["content-disposition"], fallbackName),
        };
    } catch (error: any) {
        console.error(`Error downloading ${url}:`, error);
        throw new Error(await errorMessage(error, "Failed to download the template"));
    }
};

/**
 * POST an export as an Excel file. Other migration exports are served with GET only
 * on staging (POST → 405), so a 405 retries with GET.
 */
export const downloadMigrationExport = async (url: string, fallbackName: string, failMessage: string): Promise<TemplateDownload> => {
    const config = { responseType: "blob" as const, timeout: 120000 };
    try {
        let response;
        try {
            response = await axiosConfig.post(url, {}, config);
        } catch (error: any) {
            if (error?.response?.status !== 405) throw error;
            response = await axiosConfig.get(url, config);
        }
        return {
            blob: response.data as Blob,
            fileName: parseContentDispositionFilename(response.headers?.["content-disposition"], fallbackName),
        };
    } catch (error: any) {
        console.error(`Error exporting ${url}:`, error);
        throw new Error(await errorMessage(error, failMessage));
    }
};
