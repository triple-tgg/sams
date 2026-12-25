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
 * GET an export as an Excel file. The migration exports are served with GET only
 * (POST → 405 Method Not Allowed).
 */
export const downloadMigrationExport = async (url: string, fallbackName: string, failMessage: string): Promise<TemplateDownload> => {
    try {
        const response = await axiosConfig.get(url, { responseType: "blob", timeout: 120000 });
        return {
            blob: response.data as Blob,
            fileName: parseContentDispositionFilename(response.headers?.["content-disposition"], fallbackName),
        };
    } catch (error: any) {
        console.error(`Error exporting ${url}:`, error);
        throw new Error(await errorMessage(error, failMessage));
    }
};
