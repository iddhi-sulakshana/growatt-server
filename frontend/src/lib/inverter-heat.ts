import type { DeviceStatusData } from "@/types/growatt";

/**
 * When an inverter counts as getting hot or overheated, by its hottest part. On normal sunny
 * days the shop's two SPF 6000 ES Plus peak at 50-60 °C; the inverter itself reports an
 * over-temperature fault at 100 °C (manual, fault code 02).
 */
export const WARM_FROM_C = 65;
export const HOT_FROM_C = 80;

export type HeatLevel = "normal" | "warm" | "hot";
export type PartTemperature = { label: string; celsius: number };

/** Judged on whole degrees, as shown on screen, so the colour always matches the number. */
export function heatLevel(celsius: number): HeatLevel {
    const shown = Math.round(celsius);
    if (shown >= HOT_FROM_C) return "hot";
    return shown >= WARM_FROM_C ? "warm" : "normal";
}

const PARTS = [
    ["tempInverter", "Inverter"],
    ["tempBuck1", "Solar charger 1"],
    ["tempBuck2", "Solar charger 2"],
    ["tempDcDc", "Battery converter"],
] as const;

type Temperatures = Pick<DeviceStatusData, (typeof PARTS)[number][0]>;

/** Each part's temperature. Empty on cloud data, which has none. */
export function partTemperatures(status: Temperatures | null | undefined): PartTemperature[] {
    return PARTS.flatMap(([field, label]) => {
        const value = status?.[field];
        return value ? [{ label, celsius: Number(value) }] : [];
    });
}

export function hottestPart(status: Temperatures | null | undefined): PartTemperature | null {
    return partTemperatures(status).reduce<PartTemperature | null>(
        (hottest, part) => (hottest && hottest.celsius >= part.celsius ? hottest : part),
        null
    );
}

/** Text colours, readable on both the light and the dark background. */
export const HEAT_TEXT: Record<HeatLevel, string> = {
    normal: "text-green-700 dark:text-green-400",
    warm: "text-orange-600 dark:text-orange-400",
    hot: "text-red-600 dark:text-red-400",
};

export const HEAT_NAME: Record<HeatLevel, string> = {
    normal: "normal",
    warm: "getting hot",
    hot: "overheated",
};
