import type { DeviceStatusData } from "@/types/types";

/** GroBro's decoded state as published on homeassistant/grobro/<serial>/state. */
export type GroBroState = Record<string, number | string | null | undefined>;

/**
 * GroBro publishes System_Status as a label; the dashboard expects the register code.
 * Verbatim from GroBro's SPF register map (growatt_spf_registers.json).
 */
export const SPF_SYSTEM_STATUS_CODES: Record<string, string> = {
    Standby: "0",
    "(No Use)": "1",
    Discharge: "2",
    Fault: "3",
    Flash: "4",
    "PV charge": "5",
    "AC charge": "6",
    "Combine charge": "7",
    "Combine charge and Bypass": "8",
    "PV charge and Bypass": "9",
    "AC charge and Bypass": "10",
    Bypass: "11",
    "PV charge and Discharge": "12",
};

/** Readings only the dongle has: there's no cloud value to fall back to. */
type HeatField =
    | "tempInverter"
    | "tempDcDc"
    | "tempBuck1"
    | "tempBuck2"
    | "fanInverter"
    | "fanMppt";

type NumericField = Exclude<
    keyof DeviceStatusData,
    "status" | "invStatus" | "deviceType" | HeatField
>;

/** Dashboard field → GroBro field(s). Several fields are summed. */
const FIELD_MAP: Record<NumericField, string[]> = {
    ppv1: ["PV1_Power"],
    ppv2: ["PV2_Power"],
    panelPower: ["PV1_Power", "PV2_Power"],
    vPv1: ["PV1_Voltage"],
    vPv2: ["PV2_Voltage"],
    iPv1: ["PV1_Current"],
    iPv2: ["PV2_Current"],
    iTotal: ["PV1_Current", "PV2_Current"],
    loadPower: ["Output_Power"],
    rateVA: ["Output_VA"],
    loadPrecent: ["Load_Percentage"],
    batPower: ["Battery_Power"],
    vBat: ["Battery_Voltage"],
    capacity: ["Battery_SOC"],
    gridPower: ["AC_Input_Power"],
    vAcInput: ["AC_In_Voltage"],
    fAcInput: ["AC_In_Freq"],
    vAcOutput: ["AC_Out_Voltage"],
    fAcOutput: ["AC_Out_Freq"],
};

/** Highest plausible values; a missing sensor reads 0xFFFF (6553.5 °C). */
const MAX_TEMP_C = 200;
const MAX_FAN_PERCENT = 100;

const HEAT_MAP: Record<HeatField, { source: string; max: number }> = {
    tempInverter: { source: "Inverter_Temp", max: MAX_TEMP_C },
    tempDcDc: { source: "DC_to_DC_Conv_Temp", max: MAX_TEMP_C },
    tempBuck1: { source: "BuckConverter1_Temp", max: MAX_TEMP_C },
    tempBuck2: { source: "BuckConverter2_Temp", max: MAX_TEMP_C },
    fanInverter: { source: "Inverter_Fan_Speed", max: MAX_FAN_PERCENT },
    fanMppt: { source: "MPPT_Fan_Speed", max: MAX_FAN_PERCENT },
};

const toNumber = (value: GroBroState[string]): number | null =>
    typeof value === "number" && Number.isFinite(value) ? value : null;

const format = (value: number, decimals: number): string => {
    const factor = 10 ** decimals;
    return String(Math.round(value * factor) / factor);
};

/** The temperatures and fan speeds in this reading; missing or impossible ones are left out. */
function mapHeat(state: GroBroState): Partial<Record<HeatField, string>> {
    const heat: Partial<Record<HeatField, string>> = {};
    for (const [field, { source, max }] of Object.entries(HEAT_MAP) as [
        HeatField,
        { source: string; max: number },
    ][]) {
        const value = toNumber(state[source]);
        if (value !== null && value <= max) heat[field] = format(value, 1);
    }
    return heat;
}

/**
 * Maps GroBro's SPF state onto the cloud's DeviceStatusData shape (all strings).
 * Fields GroBro lacks or doesn't send keep the last cloud value from `base`, or "".
 */
export function mapGroBroState(
    state: GroBroState,
    base: DeviceStatusData | null
): DeviceStatusData {
    const fallback = (field: keyof DeviceStatusData): string => base?.[field] ?? "";

    const numeric = {} as Record<NumericField, string>;
    for (const [field, sources] of Object.entries(FIELD_MAP) as [NumericField, string[]][]) {
        const values = sources.map((source) => toNumber(state[source]));
        if (values.some((v) => v === null)) {
            numeric[field] = fallback(field);
            continue;
        }
        const total = (values as number[]).reduce((sum, v) => sum + v, 0);
        numeric[field] = format(total, sources.length > 1 ? 1 : 2);
    }

    const label = state.System_Status;
    const status =
        typeof label === "string" && SPF_SYSTEM_STATUS_CODES[label] !== undefined
            ? SPF_SYSTEM_STATUS_CODES[label]
            : base?.status ?? (typeof label === "string" ? label : "");

    return {
        ...numeric,
        ...mapHeat(state),
        status,
        invStatus: fallback("invStatus"),
        deviceType: fallback("deviceType"),
    };
}
