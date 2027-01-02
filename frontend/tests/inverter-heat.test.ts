import { expect, test } from "bun:test";
import { heatLevel, hottestPart, partTemperatures } from "../src/lib/inverter-heat";

test("green below 65 °C, orange from 65 °C, red from 80 °C", () => {
    expect(heatLevel(64)).toBe("normal");
    expect(heatLevel(65)).toBe("warm");
    expect(heatLevel(79)).toBe("warm");
    expect(heatLevel(80)).toBe("hot");
});

test("the colour matches the whole degrees on screen", () => {
    expect(heatLevel(79.6)).toBe("hot"); // shown as 80
    expect(heatLevel(64.4)).toBe("normal"); // shown as 64
});

const status = { tempInverter: "49.8", tempDcDc: "35.6", tempBuck1: "51.8", tempBuck2: "41.1" };

test("the hottest part decides what the inverter shows", () => {
    expect(hottestPart(status)).toEqual({ label: "Solar charger 1", celsius: 51.8 });
});

test("parts without a reading are skipped", () => {
    expect(partTemperatures({ tempInverter: "49.8", tempBuck1: "" })).toEqual([
        { label: "Inverter", celsius: 49.8 },
    ]);
});

test("no temperatures (cloud data) means nothing to show", () => {
    expect(hottestPart({})).toBeNull();
    expect(hottestPart(undefined)).toBeNull();
});
