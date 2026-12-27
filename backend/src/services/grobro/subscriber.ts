import mqtt, { type MqttClient } from "mqtt";
import winston from "winston";
import { ENV } from "@/configs";
import { parseGroBroDevices, type GroBroDevice } from "./devices";
import type { LiveStatusStore } from "./live-store";
import type { GroBroState } from "./mapping";

/** GroBro's decoded-state topic for one datalogger serial. */
export function grobroStateTopic(device: string): string {
    return `homeassistant/grobro/${device}/state`;
}

/**
 * Applies one GroBro state message to the store. Empty payloads (the dongle sends
 * them), invalid JSON and non-object JSON are ignored. Returns whether it was applied.
 */
export function handleGroBroMessage(
    payload: Buffer | string,
    store: LiveStatusStore,
    now: number = Date.now()
): boolean {
    const text = typeof payload === "string" ? payload : payload.toString("utf8");
    if (text.trim() === "") return false;

    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return false;
    }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return false;

    store.updateFromGroBro(parsed as GroBroState, now);
    return true;
}

/**
 * Connects to the broker and feeds each dongle's state into its inverter's store. Returns
 * null (feature off) unless the URL and a dongle are configured. Never throws; MQTT.js
 * reconnects.
 *
 * A dongle configured without its inverter is used only if the account has a single one
 * (`onlyInverter`). With several there's no telling whose readings they are, and showing
 * them under the wrong inverter is worse than using the cloud.
 */
export function startGroBroSubscriber(deps: {
    storeFor: (sn: string) => LiveStatusStore;
    onlyInverter: () => string | null;
}): MqttClient | null {
    const url = ENV.GROBRO_MQTT_URL;
    const devices = parseGroBroDevices(ENV.GROBRO_DEVICE);
    if (!url || devices.length === 0) return null;

    const handle = createGroBroRouter(devices, deps);
    const topics = devices.map(({ dongle }) => grobroStateTopic(dongle));
    try {
        const client = mqtt.connect(url, {
            username: ENV.GROBRO_MQTT_USERNAME,
            password: ENV.GROBRO_MQTT_PASSWORD,
            reconnectPeriod: 5000,
            clientId: `growatt-dashboard-${Math.random().toString(16).slice(2, 10)}`,
        });

        client.on("connect", () => {
            winston.info(`GroBro: connected to ${url}, subscribing to ${topics.join(", ")}`);
            client.subscribe(topics, (error) => {
                if (error) winston.warn(`GroBro: subscribe failed: ${error.message}`);
            });
        });
        client.on("message", handle);
        client.on("close", () => winston.info("GroBro: connection closed, will retry"));
        client.on("error", (error) => winston.warn(`GroBro: ${error.message}`));

        return client;
    } catch (error: any) {
        winston.warn(`GroBro: could not start subscriber: ${error?.message ?? error}`);
        return null;
    }
}

/** Applies each dongle's messages to the store of the inverter it's plugged into. */
export function createGroBroRouter(
    devices: GroBroDevice[],
    deps: { storeFor: (sn: string) => LiveStatusStore; onlyInverter: () => string | null }
): (topic: string, payload: Buffer | string) => void {
    const byTopic = new Map(devices.map((device) => [grobroStateTopic(device.dongle), device]));
    const warned = new Set<string>();

    return (topic, payload) => {
        const device = byTopic.get(topic);
        if (!device) return;
        const sn = device.inverter ?? deps.onlyInverter();
        if (sn) {
            handleGroBroMessage(payload, deps.storeFor(sn));
        } else if (!warned.has(topic)) {
            warned.add(topic);
            winston.warn(
                `GroBro: ignoring dongle ${device.dongle}: set GROBRO_DEVICE to ` +
                    `${device.dongle}:<inverter serial> to say which inverter it's plugged into`
            );
        }
    };
}
