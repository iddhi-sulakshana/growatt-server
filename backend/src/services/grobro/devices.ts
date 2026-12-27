/** A Wi-Fi dongle (datalogger) and the inverter it's plugged into; null if not configured. */
export type GroBroDevice = { dongle: string; inverter: string | null };

/** Parses GROBRO_DEVICE: `dongle:inverter[,dongle:inverter]`, where `:inverter` is optional. */
export function parseGroBroDevices(value: string | undefined): GroBroDevice[] {
    return (value ?? "").split(",").flatMap((entry) => {
        const [dongle, inverter] = entry.split(":").map((part) => part.trim());
        return dongle ? [{ dongle, inverter: inverter || null }] : [];
    });
}
