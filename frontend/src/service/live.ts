import { useEffect } from "react";
import queryClient from "@/lib/QueryClient";
import { useAuthStore } from "@/lib/AuthStore";
import { apiTarget, useApiTargetStore } from "@/lib/ApiTargetStore";
import { isLocalFailureStatus, LOCAL_FETCH_OPTIONS } from "@/lib/api-target";
import { useLiveConnectionStore } from "@/lib/LiveConnectionStore";
import { liveStreamUrl } from "@/lib/inverters";
import { nextBackoffMs, parseSseChunk, shouldLogoutOnStatus } from "@/lib/sse";
import { createWatchdog, STREAM_SILENCE_TIMEOUT_MS } from "@/lib/live-status";
import type { DeviceStatusData } from "@/types/growatt";

/**
 * Opens the backend's live status stream for these inverters and writes each reading into
 * its inverter's ["device-status", sn] query cache, so every component using
 * getDeviceStatusService updates the moment a reading arrives. One connection for all of
 * them: browsers allow only six per host over HTTP/1.1. Reconnects with backoff; a 401 logs out.
 * Streams from the shop server or the cloud (ApiTargetStore) and reopens on a switch.
 */
export function useLiveDeviceStatus(sns: string[]): void {
    const token = useAuthStore((state) => state.token);
    const ready = useApiTargetStore((state) => state.ready);
    const target = useApiTargetStore((state) => state.target);
    const baseUrl = useApiTargetStore((state) => state.baseUrl);
    const streamUrl = sns.length ? liveStreamUrl(baseUrl, sns) : null;

    useEffect(() => {
        if (!token || !ready || !streamUrl) return;
        const local = target === "local";

        const controller = new AbortController();
        const { setConnected } = useLiveConnectionStore.getState();
        let attempt = 0;
        let retryTimer: ReturnType<typeof setTimeout> | undefined;

        const scheduleReconnect = () => {
            if (controller.signal.aborted) return;
            setConnected(false);
            retryTimer = setTimeout(connect, nextBackoffMs(attempt++));
        };

        const connect = async () => {
            // Per-connection abort, also fired by the effect's cleanup. The watchdog aborts
            // a connection that has gone silent (no event or heartbeat for 45 s), e.g. a
            // half-open socket after sleep, so it reconnects instead of freezing.
            const connection = new AbortController();
            const abortConnection = () => connection.abort();
            controller.signal.addEventListener("abort", abortConnection, { once: true });
            const watchdog = createWatchdog(STREAM_SILENCE_TIMEOUT_MS, abortConnection);
            watchdog.reset();
            try {
                const response = await fetch(streamUrl, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: connection.signal,
                    ...(local ? LOCAL_FETCH_OPTIONS : {}),
                });
                if (shouldLogoutOnStatus(response.status)) {
                    setConnected(false);
                    // The shop server not accepting the session moves to the cloud
                    // (which reopens this stream); only the cloud's 401 logs out.
                    if (local) apiTarget.reportLocalUnauthorized(token);
                    else useAuthStore.getState().logout();
                    return;
                }
                if (!response.ok || !response.body) {
                    if (local && isLocalFailureStatus(response.status)) apiTarget.reportLocalFailure();
                    scheduleReconnect();
                    return;
                }

                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let buffer = "";
                for (;;) {
                    const { value, done } = await reader.read();
                    if (done) break;
                    watchdog.reset();
                    buffer += decoder.decode(value, { stream: true });
                    const { events, rest } = parseSseChunk(buffer);
                    buffer = rest;
                    for (const event of events) {
                        if (event.event !== "status") continue;
                        let data: DeviceStatusData;
                        try {
                            data = JSON.parse(event.data);
                        } catch {
                            continue;
                        }
                        queryClient.setQueryData(["device-status", data.sn ?? ""], {
                            status: 200,
                            message: "live",
                            data,
                        });
                        attempt = 0;
                        if (!useLiveConnectionStore.getState().connected) setConnected(true);
                    }
                }
                if (local && !controller.signal.aborted) apiTarget.reportLocalFailure();
                scheduleReconnect();
            } catch {
                // Not our own abort (a target switch or unmount): the shop server may be gone.
                if (local && !controller.signal.aborted) apiTarget.reportLocalFailure();
                scheduleReconnect();
            } finally {
                watchdog.stop();
                controller.signal.removeEventListener("abort", abortConnection);
            }
        };

        connect();

        return () => {
            controller.abort();
            clearTimeout(retryTimer);
            setConnected(false);
        };
    }, [token, ready, target, streamUrl]);
}
