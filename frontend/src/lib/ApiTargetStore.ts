import { create } from "zustand";
import QueryClient from "./QueryClient";
import { useAuthStore } from "./AuthStore";
import {
    createApiTargetController,
    probeLocalApi,
    type TargetState,
} from "./api-target";

/** While on the cloud, look for the shop server again this often (only while the tab is visible). */
const RECHECK_INTERVAL_MS = 30_000;

const cloudUrl: string = import.meta.env.VITE_API_URL;
const localUrl: string | undefined = import.meta.env.VITE_LOCAL_API_URL || undefined;

/** The shop server's API, when this build looks for one (VITE_LOCAL_API_URL). */
export const LOCAL_API_URL = localUrl;

/** Which backend requests go to right now. Not persisted: every load probes again. */
export const useApiTargetStore = create<TargetState>()(() => ({
    target: "cloud",
    baseUrl: cloudUrl,
    ready: !localUrl,
}));

export const apiTarget = createApiTargetController({
    cloudUrl,
    localUrl,
    probe: (url) => probeLocalApi(url),
    getToken: () => useAuthStore.getState().token,
    onChange: (state) => {
        const wasReady = useApiTargetStore.getState().ready;
        useApiTargetStore.setState(state);
        // Refetch everything from the backend we just switched to. Not on the first
        // choice: requests made before it are still waiting for it.
        if (wasReady) QueryClient.invalidateQueries();
    },
});

/** Starts looking for the shop server. Call once at startup. */
export function startApiTargetWatch(): void {
    if (!localUrl) return;
    apiTarget.recheck();
    setInterval(() => {
        if (!document.hidden && apiTarget.getState().target === "cloud") apiTarget.recheck();
    }, RECHECK_INTERVAL_MS);
    // Back online, or back to the tab (e.g. the phone woke up somewhere else): check again.
    window.addEventListener("online", () => apiTarget.recheck());
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) apiTarget.recheck();
    });
}
