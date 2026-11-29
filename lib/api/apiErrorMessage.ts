/** Backend sends `{ message: "error", error: "<detail>" }` — prefer `error` when `message` is empty or the generic "error". */
export function getApiErrorMessage(error: any): string | undefined {
    const data = error?.response?.data;
    const isUseful = (v: unknown): v is string =>
        typeof v === "string" && v.trim() !== "" && v.trim().toLowerCase() !== "error";
    if (isUseful(data?.message)) return data.message;
    if (isUseful(data?.error)) return data.error;
    if (isUseful(error?.message)) return error.message;
    return undefined;
}
