import type { Response } from "express";
import winston from "winston";
import type { LiveDeviceStatus, LiveStatusStore } from "@/services/grobro/live-store";
import { createCoalescer } from "@/utils/coalesce";

/**
 * Server-Sent Events stream of the live status of one or more inverters. For each one it
 * sends the current status at once, then each update (coalesced), and, while its local
 * data is stale, refreshes from the cloud so the client keeps getting fresh values. Every
 * event carries the inverter's `sn`. A heartbeat comment keeps the connection open.
 */
export function createLiveStreamHandler(deps: {
    storeFor: (sn: string) => LiveStatusStore;
    refresh: (sn: string) => Promise<unknown>;
    coalesceMs?: number;
    heartbeatMs?: number;
    fallbackPollMs?: number;
}): (res: Response, sns: string[]) => void {
    const {
        storeFor,
        refresh,
        coalesceMs = 500,
        heartbeatMs = 15_000,
        fallbackPollMs = 5_000,
    } = deps;

    // One cloud poller per inverter, shared by every open stream and running only while at
    // least one is open, with at most one refresh in flight: the Growatt client handles one
    // request at a time, and overlapping refreshes would queue up behind a slow cloud.
    const pollers = new Map<string, { clients: number; timer: ReturnType<typeof setInterval> }>();
    const refreshing = new Set<string>();
    const pollCloud = (sn: string) => {
        if (refreshing.has(sn) || storeFor(sn).isLive()) return;
        refreshing.add(sn);
        refresh(sn)
            .catch((error) =>
                winston.warn(`Live stream: cloud refresh failed: ${error?.message ?? error}`)
            )
            .finally(() => refreshing.delete(sn));
    };
    const acquirePoller = (sn: string) => {
        const poller = pollers.get(sn);
        if (poller) poller.clients++;
        else pollers.set(sn, { clients: 1, timer: setInterval(() => pollCloud(sn), fallbackPollMs) });
    };
    const releasePoller = (sn: string) => {
        const poller = pollers.get(sn);
        if (!poller || --poller.clients > 0) return;
        clearInterval(poller.timer);
        pollers.delete(sn);
    };

    return (res, sns) => {
        res.status(200);
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("X-Accel-Buffering", "no");
        res.flushHeaders();

        let closed = false;

        const stops = [...new Set(sns)].map((sn) => {
            const store = storeFor(sn);
            const send = (status: LiveDeviceStatus) => {
                if (!closed) res.write(`event: status\ndata: ${JSON.stringify({ ...status, sn })}\n\n`);
            };

            const initial = store.current();
            if (initial) send(initial);

            const coalescer = createCoalescer<LiveDeviceStatus>(coalesceMs, send);
            const unsubscribe = store.subscribe((status) => coalescer.push(status));
            acquirePoller(sn);
            return () => {
                releasePoller(sn);
                coalescer.stop();
                unsubscribe();
            };
        });

        const heartbeat = setInterval(() => {
            if (!closed) res.write(": ping\n\n");
        }, heartbeatMs);

        // res "close", not req "close": on Node-compatible runtimes the request emits
        // "close" as soon as its (empty) body is read, which would end the stream at once.
        res.on("close", () => {
            if (closed) return;
            closed = true;
            clearInterval(heartbeat);
            for (const stop of stops) stop();
        });
    };
}
