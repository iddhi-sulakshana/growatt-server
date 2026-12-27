import { afterAll, beforeEach, expect, test } from "bun:test";
import { ENV } from "@/configs";
import { mergeInverters, toInverters } from "@/utils/inverters";
import Growatt from "./growatt";
import { getGrowattInstance } from "./growatt-instance";
import { findInverter, findInverterToChange, listInverters, requireCloud } from "./inverters";

const sns = (list: { sn: string }[]) => list.map((inverter) => inverter.sn);

test("only battery inverters are listed, sorted by serial whatever the portal's order", () => {
    const list = mergeInverters(
        toInverters("1", [
            ["storage", "SNB", "", ""],
            ["max", "SOLAR-ONLY", "", ""],
            ["storage", "SN9", "", ""],
        ])
    );
    expect(sns(list)).toEqual(["SN9", "SNB"]);
});

test("a cloud entry replaces one known only from a dongle, never the other way round", () => {
    const paired = [{ sn: "A", cloud: null }];
    const cloud = toInverters("1", [["storage", "A", "", ""]]);
    expect(mergeInverters(paired, cloud)[0]!.cloud?.plantId).toBe("1");
    expect(mergeInverters(cloud, paired)[0]!.cloud?.plantId).toBe("1");
});

// A small Growatt portal: two plants with one inverter each, and a switch to break one.
let plants: Record<string, string[][] | "broken"> = {};
const portal = Bun.serve({
    port: 0,
    async fetch(req) {
        const { pathname } = new URL(req.url);
        if (pathname === "/login") {
            return Response.json({ result: 1 }, { headers: { "Set-Cookie": "JSESSIONID=x" } });
        }
        if (pathname === "/index/getPlantListTitle") {
            return Response.json(Object.keys(plants).map((id) => ({ id })));
        }
        if (pathname === "/panel/getDevicesByPlant") {
            const devices = plants[new URLSearchParams(await req.text()).get("plantId")!]!;
            if (devices === "broken") return Response.json({ result: 0, msg: "busy" });
            return Response.json({ result: 1, obj: { storage: devices } });
        }
        return new Response("", { status: 200 });
    },
});
afterAll(() => portal.stop(true));

beforeEach(() => {
    ENV.GROWATT_SERVER = `http://127.0.0.1:${portal.port}`;
    ENV.GROWATT_USERNAME = "user";
    ENV.GROWATT_PASSWORD = "pass";
    ENV.GROBRO_DEVICE = undefined;
});

test("login finds the inverters in every plant, and a failed refresh keeps them", async () => {
    plants = { "1": [["SNB", "", ""]], "2": [["SN9", "", ""]] };
    const growatt = new Growatt();
    await growatt.login();
    expect(sns(growatt.getInverters())).toEqual(["SN9", "SNB"]);
    expect(growatt.getInverters()[0]!.cloud?.plantId).toBe("2");

    plants["2"] = "broken";
    await growatt.login();
    expect(sns(growatt.getInverters())).toEqual(["SN9", "SNB"]);
});

test("with the cloud down, an inverter paired with a dongle is still listed", async () => {
    expect(() => findInverter()).toThrow("No inverter available");
    ENV.GROBRO_DEVICE = "DONGLE:SN9";
    expect(sns(listInverters())).toEqual(["SN9"]);
    expect(() => requireCloud(findInverter("SN9"))).toThrow("not available from the Growatt cloud");
});

test("choosing an inverter", async () => {
    plants = { "1": [["SNB", "", ""], ["SN9", "", ""]] };
    await getGrowattInstance().login();
    expect(findInverter().sn).toBe("SN9");
    expect(findInverter("SNB").sn).toBe("SNB");
    expect(() => findInverter("NOPE")).toThrow("No inverter NOPE");
    expect(findInverterToChange("SNB").sn).toBe("SNB");
    expect(() => findInverterToChange()).toThrow("Say which inverter to change");
});
