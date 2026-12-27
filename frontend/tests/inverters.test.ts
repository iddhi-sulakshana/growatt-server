import { expect, test } from "bun:test";
import { defaultInverter, labelInverters, liveStreamUrl, snParam } from "../src/lib/inverters";

test("inverters are named in the backend's order", () => {
    expect(labelInverters([{ sn: "A" }, { sn: "B" }])).toEqual([
        { sn: "A", label: "Machine 1" },
        { sn: "B", label: "Machine 2" },
    ]);
});

test("a phone opens on the second inverter, or the only one", () => {
    const [a, b] = labelInverters([{ sn: "A" }, { sn: "B" }]);
    expect(defaultInverter([a!, b!])).toBe(b);
    expect(defaultInverter([a!])).toBe(a);
    expect(defaultInverter([])).toBeUndefined();
});

test("one stream asks for every inverter", () => {
    expect(liveStreamUrl("/api/v1", ["A", "B"])).toBe("/api/v1/growatt/live?sn=A,B");
});

test("a backend without serial numbers is asked the old way", () => {
    expect(liveStreamUrl("/api/v1", [""])).toBe("/api/v1/growatt/live");
    expect(snParam("")).toEqual({});
    expect(snParam("A")).toEqual({ sn: "A" });
});
