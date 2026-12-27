import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { LiveStatusStore, liveStoreFor, resetLiveStores } from "@/services/grobro/live-store";
import { getGrowattInstance } from "@/services/growatt-instance";
import { ENV } from "@/configs";
import { toInverters } from "@/utils/inverters";
import { createLiveStreamHandler } from "./live";
import {
    getDeviceStatusDataService,
    setAcOutputSourceService,
    setChargeSourceService,
    setMaxChargeCurrentService,
} from "./service";

const sample = (pv1: number) => ({ System_Status: "PV charge", PV1_Power: pv1, PV2_Power: 0, Battery_SOC: 80 });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let server: Server | null = null;

/** A handler for a single inverter "A" backed by `store`. */
const oneInverter = ({
    store,
    refresh = async () => {},
    ...timing
}: {
    store: LiveStatusStore;
    refresh?: () => Promise<unknown>;
    coalesceMs?: number;
    heartbeatMs?: number;
    fallbackPollMs?: number;
}): express.RequestHandler => {
    const stream = createLiveStreamHandler({ storeFor: () => store, refresh, ...timing });
    return (_req, res) => stream(res, ["A"]);
};

async function openStream(handler: express.RequestHandler) {
    const app = express();
    app.get("/live", handler);
    server = app.listen(0);
    await new Promise((resolve) => server!.once("listening", resolve));
    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}/live`);
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let text = "";
    const readFor = async (ms: number) => {
        const deadline = Date.now() + ms;
        while (Date.now() < deadline) {
            const chunk = await Promise.race([
                reader.read(),
                sleep(Math.max(1, deadline - Date.now())).then(() => null),
            ]);
            if (!chunk || chunk.done) continue;
            text += decoder.decode(chunk.value, { stream: true });
        }
        return text;
    };
    return { res, reader, readFor };
}

const statusEvents = (text: string) =>
    text
        .split("\n\n")
        .filter((block) => block.startsWith("event: status"))
        .map((block) => JSON.parse(block.split("\ndata: ")[1]!));

afterEach(() => {
    server?.close();
    server = null;
});

test("sends the current status immediately with SSE headers", async () => {
    const store = new LiveStatusStore();
    store.updateFromGroBro(sample(500));
    const { res, reader, readFor } = await openStream(
        oneInverter({ store, refresh: async () => {} })
    );
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(res.headers.get("x-accel-buffering")).toBe("no");
    const events = statusEvents(await readFor(60));
    expect(events).toHaveLength(1);
    expect(events[0].source).toBe("grobro");
    expect(events[0].panelPower).toBe("500");
    await reader.cancel();
});

test("rapid updates are coalesced and the last value wins", async () => {
    const store = new LiveStatusStore();
    store.updateFromGroBro(sample(100));
    const { reader, readFor } = await openStream(
        oneInverter({ store, refresh: async () => {}, coalesceMs: 50 })
    );
    await readFor(30); // initial event
    store.updateFromGroBro(sample(200));
    store.updateFromGroBro(sample(300));
    store.updateFromGroBro(sample(400));
    const events = statusEvents(await readFor(80));
    const updates = events.slice(1);
    expect(updates.length).toBeLessThanOrEqual(2);
    expect(updates.at(-1).panelPower).toBe("400");
    await reader.cancel();
});

test("sends heartbeat comments", async () => {
    const store = new LiveStatusStore();
    const { reader, readFor } = await openStream(
        oneInverter({ store, refresh: async () => {}, heartbeatMs: 30 })
    );
    expect(await readFor(80)).toContain(": ping\n\n");
    await reader.cancel();
});

test("polls the cloud while local data is stale", async () => {
    const store = new LiveStatusStore();
    let calls = 0;
    const { reader, readFor } = await openStream(
        oneInverter({ store, refresh: async () => void calls++, fallbackPollMs: 30 })
    );
    await readFor(100);
    expect(calls).toBeGreaterThanOrEqual(1);
    await reader.cancel();
});

test("a closed client stops polling and unsubscribes", async () => {
    const store = new LiveStatusStore();
    let calls = 0;
    const { reader, readFor } = await openStream(
        oneInverter({ store, refresh: async () => void calls++, fallbackPollMs: 30 })
    );
    await readFor(50);
    expect(store.subscriberCount()).toBe(1);
    await reader.cancel();
    await sleep(60);
    const after = calls;
    await sleep(100);
    expect(calls).toBe(after);
    expect(store.subscriberCount()).toBe(0);
});

test("slow cloud refreshes never overlap, even with several clients", async () => {
    const store = new LiveStatusStore();
    let inFlight = 0;
    let maxInFlight = 0;
    let calls = 0;
    const handler = oneInverter({
        store,
        fallbackPollMs: 20,
        refresh: async () => {
            calls++;
            inFlight++;
            maxInFlight = Math.max(maxInFlight, inFlight);
            await sleep(100);
            inFlight--;
        },
    });
    const app = express();
    app.get("/live", handler);
    server = app.listen(0);
    await new Promise((resolve) => server!.once("listening", resolve));
    const { port } = server.address() as AddressInfo;
    const a = await fetch(`http://127.0.0.1:${port}/live`);
    const b = await fetch(`http://127.0.0.1:${port}/live`);
    await sleep(260);
    expect(maxInFlight).toBe(1);
    expect(calls).toBeLessThanOrEqual(3); // one shared poller, not one per client
    await a.body!.cancel();
    await b.body!.cancel();
});

test("one stream carries several inverters, each event naming its own", async () => {
    const stores = { A: new LiveStatusStore(), B: new LiveStatusStore() };
    stores.A.updateFromGroBro(sample(100));
    stores.B.updateFromGroBro(sample(200));
    const stream = createLiveStreamHandler({
        storeFor: (sn) => stores[sn as "A" | "B"],
        refresh: async () => {},
        coalesceMs: 10,
    });
    const { reader, readFor } = await openStream((_req, res) => stream(res, ["A", "B"]));
    setTimeout(() => stores.B.updateFromGroBro(sample(250)), 30);
    const events = statusEvents(await readFor(100));
    expect(events.map((e) => [e.sn, e.panelPower])).toEqual([
        ["A", "100"],
        ["B", "200"],
        ["B", "250"],
    ]);
    await reader.cancel();
});

test("an inverter whose cloud refresh hangs or fails doesn't hold up the other", async () => {
    const stores = { A: new LiveStatusStore(), B: new LiveStatusStore() };
    const calls = { A: 0, B: 0 };
    const stream = createLiveStreamHandler({
        storeFor: (sn) => stores[sn as "A" | "B"],
        refresh: (sn) => {
            calls[sn as "A" | "B"]++;
            return sn === "A" ? new Promise(() => {}) : Promise.reject(new Error("offline"));
        },
        fallbackPollMs: 20,
    });
    const { reader, readFor } = await openStream((_req, res) => stream(res, ["A", "B"]));
    await readFor(150);
    expect(calls.A).toBe(1); // still waiting for its first refresh
    expect(calls.B).toBeGreaterThanOrEqual(3); // keeps trying
    await reader.cancel();
});

/** Two inverters in the account, "A" and "B", with cloud requests answered by `status`. */
function mockAccount(status: (sn: string) => Record<string, string> | null) {
    const instance = getGrowattInstance();
    ENV.GROBRO_DEVICE = undefined;
    const spies = [
        spyOn(instance, "getInverters").mockReturnValue([
            ...toInverters("1", [["storage", "A", "", ""]]),
            ...toInverters("2", [["storage", "B", "", ""]]),
        ]),
        spyOn(instance, "getPlantDeviceStatusData").mockImplementation(
            async ({ device }) => status(device[1]) as any
        ),
    ] as const;
    return { cloud: spies[1], restore: () => spies.forEach((spy) => spy.mockRestore()) };
}

beforeEach(() => resetLiveStores());

test("device-status answers from fresh GroBro data without calling the cloud", async () => {
    const { cloud, restore } = mockAccount(() => null);
    liveStoreFor("B").updateFromGroBro(sample(700));
    const response = await getDeviceStatusDataService("B");
    expect(response.data.source).toBe("grobro");
    expect(response.data.panelPower).toBe("700");
    expect(cloud).toHaveBeenCalledTimes(0);
    restore();
});

test("device-status asks the cloud about the inverter that was asked for", async () => {
    const { cloud, restore } = mockAccount((sn) => ({ panelPower: sn === "B" ? "999" : "111" }));
    liveStoreFor("A").updateFromGroBro(sample(700)); // A is live locally; B isn't
    const response = await getDeviceStatusDataService("B");
    expect(cloud).toHaveBeenCalledTimes(1);
    expect(cloud.mock.calls[0]![0].plantId).toBe("2");
    expect(response.data.source).toBe("cloud");
    expect(response.data.panelPower).toBe("999");
    expect(liveStoreFor("A").current()?.panelPower).toBe("700");
    restore();
});

test("without a serial, device-status answers for the first inverter", async () => {
    const { restore } = mockAccount((sn) => ({ panelPower: sn === "B" ? "111" : "999" }));
    expect((await getDeviceStatusDataService()).data.panelPower).toBe("111");
    restore();
});

test("an unknown inverter is a 404", async () => {
    const { restore } = mockAccount(() => null);
    await expect(getDeviceStatusDataService("NOPE")).rejects.toMatchObject({ status: 404 });
    restore();
});

test("a setting goes only to the chosen inverter, and is refused without one", async () => {
    const { restore } = mockAccount(() => null);
    const set = spyOn(getGrowattInstance(), "setStorageSetting").mockResolvedValue({
        success: true,
        msg: "ok",
    } as any);
    for (const change of [
        setMaxChargeCurrentService,
        setAcOutputSourceService,
        setChargeSourceService,
    ]) {
        set.mockClear();
        await expect(change({ value: 1 })).rejects.toMatchObject({ status: 400 });
        expect(set).toHaveBeenCalledTimes(0);
        await change({ value: 1, sn: "B" });
        expect(set).toHaveBeenCalledTimes(1);
        expect(set.mock.calls[0]![1]).toBe("B");
    }
    set.mockRestore();
    restore();
});
