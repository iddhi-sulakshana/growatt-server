/** `sn` is "" for a backend from before it could tell inverters apart. */
export type InverterInfo = { sn: string; label: string };

/** Names the inverters in the backend's order: Machine 1, Machine 2, … */
export function labelInverters(inverters: { sn: string }[]): InverterInfo[] {
    return inverters.map(({ sn }, index) => ({ sn, label: `Machine ${index + 1}` }));
}

/** What a screen with room for one inverter opens on: the second, or the only one. */
export function defaultInverter(inverters: InverterInfo[]): InverterInfo | undefined {
    return inverters[1] ?? inverters[0];
}

/** The `sn` query parameter; left out for a backend that doesn't know it. */
export function snParam(sn: string): { sn?: string } {
    return sn ? { sn } : {};
}

/** The live stream's address for these inverters. */
export function liveStreamUrl(baseUrl: string, sns: string[]): string {
    const known = sns.filter(Boolean);
    const query = known.length ? `?sn=${known.map(encodeURIComponent).join(",")}` : "";
    return `${baseUrl}/growatt/live${query}`;
}
