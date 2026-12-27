import type { Device, Devices } from "@/types/types";

export type Inverter = {
    sn: string;
    /** Where the Growatt account has it; null if it's only known from GROBRO_DEVICE. */
    cloud: { plantId: string; device: Device } | null;
};

/** Growatt device types with a battery and a status page: what the dashboard can draw. */
const BATTERY_INVERTER_TYPES: Device[0][] = ["storage", "mix", "spa", "hps", "tlxh"];

/** The battery inverters among a plant's devices. */
export function toInverters(plantId: string, devices: Devices): Inverter[] {
    return devices
        .filter(([type]) => BATTERY_INVERTER_TYPES.includes(type))
        .map((device) => ({ sn: device[1], cloud: { plantId, device } }));
}

/**
 * Joins inverter lists. For one that's in several, the last list with a cloud entry wins.
 * Sorted by serial number, highest first: at the shop that makes the newer inverter
 * "Machine 1", and the names don't swap when the Growatt portal lists them in another order.
 */
export function mergeInverters(...lists: Inverter[][]): Inverter[] {
    const bySn = new Map<string, Inverter>();
    for (const inverter of lists.flat()) {
        if (inverter.cloud || !bySn.has(inverter.sn)) bySn.set(inverter.sn, inverter);
    }
    return [...bySn.values()].sort((a, b) => (a.sn > b.sn ? -1 : a.sn < b.sn ? 1 : 0));
}
