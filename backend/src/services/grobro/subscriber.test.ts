import { beforeEach, expect, test } from "bun:test";
import { ENV } from "@/configs";
import { LiveStatusStore } from "./live-store";
import { parseGroBroDevices } from "./devices";
import {
    createGroBroRouter,
    grobroStateTopic,
    handleGroBroMessage,
    startGroBroSubscriber,
} from "./subscriber";

const sample = { System_Status: "PV charge", PV1_Power: 500.0, PV2_Power: 480.0, Battery_SOC: 80 };

let store: LiveStatusStore;
beforeEach(() => {
    store = new LiveStatusStore();
});

test("state topic for a datalogger serial", () => {
    expect(grobroStateTopic("ABC")).toBe("homeassistant/grobro/ABC/state");
});

test("empty payload (the dongle sends 0-byte messages) is ignored", () => {
    expect(handleGroBroMessage(Buffer.alloc(0), store)).toBe(false);
    expect(store.isLive()).toBe(false);
});

test("non-JSON and non-object payloads are ignored", () => {
    expect(handleGroBroMessage("not json", store)).toBe(false);
    expect(handleGroBroMessage("[1,2]", store)).toBe(false);
    expect(handleGroBroMessage("null", store)).toBe(false);
    expect(store.current()).toBeNull();
});

test("a valid state makes the store live", () => {
    expect(handleGroBroMessage(JSON.stringify(sample), store, 1000)).toBe(true);
    expect(store.isLive(1000)).toBe(true);
    expect(store.current()?.panelPower).toBe("980");
});

test("GROBRO_DEVICE pairs dongles with inverters", () => {
    expect(parseGroBroDevices(undefined)).toEqual([]);
    expect(parseGroBroDevices("")).toEqual([]);
    expect(parseGroBroDevices("D1")).toEqual([{ dongle: "D1", inverter: null }]);
    expect(parseGroBroDevices(" D1:A , D2:B,")).toEqual([
        { dongle: "D1", inverter: "A" },
        { dongle: "D2", inverter: "B" },
    ]);
});

/** Routes messages into one store per inverter, as index.ts does. */
function routerWith(value: string, onlyInverter: string | null = null) {
    const stores = new Map<string, LiveStatusStore>();
    const storeFor = (sn: string) => {
        if (!stores.has(sn)) stores.set(sn, new LiveStatusStore());
        return stores.get(sn)!;
    };
    const route = createGroBroRouter(parseGroBroDevices(value), {
        storeFor,
        onlyInverter: () => onlyInverter,
    });
    return { stores, route };
}
const message = JSON.stringify(sample);

test("each dongle's readings go only to its own inverter", () => {
    const { stores, route } = routerWith("D1:A,D2:B");
    route(grobroStateTopic("D2"), message);
    route(grobroStateTopic("OTHER"), message);
    expect([...stores.keys()]).toEqual(["B"]);
    expect(stores.get("B")!.current()?.panelPower).toBe("980");
});

test("an unpaired dongle is used only when there's one inverter", () => {
    const single = routerWith("D1", "A");
    single.route(grobroStateTopic("D1"), message);
    expect([...single.stores.keys()]).toEqual(["A"]);

    const several = routerWith("D1", null);
    several.route(grobroStateTopic("D1"), message);
    expect(several.stores.size).toBe(0);
});

test("subscriber is off when GROBRO_* env is unset or empty", () => {
    const deps = { storeFor: () => store, onlyInverter: () => null };
    ENV.GROBRO_MQTT_URL = undefined;
    ENV.GROBRO_DEVICE = undefined;
    expect(startGroBroSubscriber(deps)).toBeNull();
    ENV.GROBRO_MQTT_URL = "";
    ENV.GROBRO_DEVICE = "";
    expect(startGroBroSubscriber(deps)).toBeNull();
});
