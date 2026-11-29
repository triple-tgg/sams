import axiosConfig from "@/lib/axios.config";
import type { RoleOption } from "./serviceTypeRole";

/** Which of the two role-priced services a THF has. */
export interface ThfServices {
    standby: boolean;
    onCall: boolean;
}

const SERVICES = [
    { key: "standby", rate: "standbyRate", label: "Standby" },
    { key: "onCall", rate: "onCallRate", label: "On-Call" },
] as const;

/** "On Call", "On-Call" and "oncall" are the same sub type. */
const normalize = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");

/** Pre-check doesn't say which services a THF has, so they are read from the THF detail. */
export async function readThfServices(thf: {
    lineMaintenanceId: number;
    thfNumber: string | null;
    flightInfosId?: number | null;
}): Promise<ThfServices> {
    const failure = `Could not read the services of ${thf.thfNumber || `THF #${thf.lineMaintenanceId}`}.`;
    if (!thf.flightInfosId) throw new Error(failure);

    const res = await axiosConfig.get(`/lineMaintenances/flightInfo/${thf.flightInfosId}`);
    if (res.data?.message === "error") throw new Error(res.data.error || failure);

    const detail = res.data?.responseData;
    if (detail?.lineMaintenance?.id !== thf.lineMaintenanceId) throw new Error(failure);

    const checks: { checkSubType: string[] | null }[] = detail.aircraft?.aircraftCheckType ?? [];
    const names = new Set(checks.flatMap((check) => check.checkSubType ?? []).map(normalize));
    const services = { standby: names.has("standby"), onCall: names.has("oncall") };
    // Only asked for THFs that have one of the two, so finding neither means the detail wasn't understood
    if (!services.standby && !services.onCall) throw new Error(failure);
    return services;
}

const missing = (option: RoleOption, services: ThfServices | null) =>
    SERVICES.filter((service) => services?.[service.key] && !((option[service.rate] ?? 0) > 0));

/** "234 USD"; "-" when there is no rate. The unit is left out while the currency is unknown. */
export const formatRate = (rate: number | null, currency: string): string => {
    if (!rate || rate <= 0) return "-";
    const amount = rate.toLocaleString("en-US", { maximumFractionDigits: 2 });
    return currency ? `${amount} ${currency}` : amount;
};

/** Services of the THF that this role has no rate for. */
export const getMissingServices = (option: RoleOption, services: ThfServices | null): string[] =>
    missing(option, services).map((service) => service.label);

/** One warning per service that would not be charged with this role. */
export const describeMissingRates = (
    option: RoleOption,
    options: RoleOption[],
    services: ThfServices | null,
): string[] =>
    missing(option, services).map(({ rate, label }) => {
        const others = options.filter((other) => other.id !== option.id && (other[rate] ?? 0) > 0);
        const reason = others.length
            ? `${option.name} has no ${label} rate (only ${others.map((other) => other.name).join(", ")} has one)`
            : `the contract has no ${label} rate`;
        return `${label} will not be charged: ${reason}.`;
    });
