import { ENV } from "@/configs";
import { ApiError } from "@/types/api-contract";
import HTTP_STATUS from "@/types/status-codes";
import type { Device } from "@/types/types";
import { mergeInverters, type Inverter } from "@/utils/inverters";
import { parseGroBroDevices } from "./grobro/devices";
import { growatt } from "./growatt-instance";

/**
 * Every inverter the dashboard can show: those in the Growatt account, plus those paired
 * with a local dongle, which stay listed while the cloud is unreachable.
 */
export function listInverters(): Inverter[] {
    const paired = parseGroBroDevices(ENV.GROBRO_DEVICE).flatMap(({ inverter }) =>
        inverter ? [{ sn: inverter, cloud: null }] : []
    );
    return mergeInverters(paired, growatt.getInverters());
}

/** The inverter with this serial number, or the first one when `sn` is left out. */
export function findInverter(sn?: string): Inverter {
    const inverters = listInverters();
    if (inverters.length === 0) {
        throw new ApiError("Growatt: No inverter available", HTTP_STATUS.SERVICE_UNAVAILABLE);
    }
    const inverter = sn ? inverters.find((i) => i.sn === sn) : inverters[0];
    if (!inverter) throw new ApiError(`Growatt: No inverter ${sn}`, HTTP_STATUS.NOT_FOUND);
    return inverter;
}

/**
 * Like findInverter, for changing a setting: with several inverters the request must say
 * which one, so a page cached from before there were two can't change the wrong one.
 */
export function findInverterToChange(sn?: string): Inverter {
    if (!sn && listInverters().length > 1) {
        throw new ApiError(
            "Say which inverter to change (reload the page if it's an old one)",
            HTTP_STATUS.BAD_REQUEST
        );
    }
    return findInverter(sn);
}

/** The inverter's place in the Growatt account, for a request to the cloud. */
export function requireCloud(inverter: Inverter): { plantId: string; device: Device } {
    if (!inverter.cloud) {
        throw new ApiError(
            `Growatt: Inverter ${inverter.sn} is not available from the Growatt cloud`,
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }
    return inverter.cloud;
}
