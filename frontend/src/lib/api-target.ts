// Chooses which backend the dashboard talks to: the shop server on the LAN
// (VITE_LOCAL_API_URL, e.g. http://growatt.lan/api/v1) when this browser can reach it,
// otherwise the cloud backend (VITE_API_URL).
//
// The app on Vercel is served over HTTPS, and browsers block an HTTPS page from calling
// an http:// address ("mixed content"); CORS headers can't lift that. Chrome 142+ makes
// one exception (Local Network Access): a request marked `targetAddressSpace: "local"`
// may reach a LAN address over http:// once the user allows "local network access" for
// the site. Browsers without it (Safari, everything on iOS) fail the probe and stay on
// the cloud.

declare global {
    interface RequestInit {
        /** Chrome's Local Network Access hint; other browsers ignore it. */
        targetAddressSpace?: "local" | "loopback" | "public";
    }
}

/** Spread into fetch/axios options for every request to the shop server. */
export const LOCAL_FETCH_OPTIONS = { targetAddressSpace: "local" } as const;

/**
 * How long a probe may wait in total. Generous because Chrome holds the request while
 * its "allow local network access" prompt is on screen.
 */
export const LOCAL_PROBE_TIMEOUT_MS = 60_000;

/** How long callers wait for the probe before using the cloud for now. */
export const LOCAL_QUICK_ANSWER_MS = 2_500;

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Whether the Growatt backend answers at `baseUrl`. Checks its /health body, not just
 * the status, so another app on the same host (the store app) doesn't count.
 */
export async function probeLocalApi(
    baseUrl: string,
    {
        fetchImpl = (url, init) => fetch(url, init),
        timeoutMs = LOCAL_PROBE_TIMEOUT_MS,
    }: { fetchImpl?: FetchLike; timeoutMs?: number } = {}
): Promise<boolean> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetchImpl(`${baseUrl}/health`, {
            ...LOCAL_FETCH_OPTIONS,
            cache: "no-store",
            signal: controller.signal,
        });
        if (!response.ok) return false;
        const body = await response.json();
        return body?.status === 200 && body?.message === "Server is running";
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

/** A failed request to the shop server that suggests it's gone (no answer, or 5xx). */
export function isLocalFailureStatus(status: number | undefined): boolean {
    return status === undefined || status >= 500;
}

export type ApiTarget = "local" | "cloud";
export type TargetState = { target: ApiTarget; baseUrl: string; ready: boolean };

export type ApiTargetController = {
    getState(): TargetState;
    /** Settles once the first choice is made (at most LOCAL_QUICK_ANSWER_MS after the first recheck). */
    ready: Promise<void>;
    /** Probes the shop server and switches to it or away from it. Overlapping calls share one probe. */
    recheck(): Promise<void>;
    /** A request to the shop server failed without an answer or with a 5xx: recheck it. */
    reportLocalFailure(): Promise<void>;
    /** The shop server rejected this token (its JWT_SECRET differs): use the cloud for it. */
    reportLocalUnauthorized(token: string): void;
};

export function createApiTargetController(opts: {
    cloudUrl: string;
    localUrl: string | undefined;
    probe: (localUrl: string) => Promise<boolean>;
    getToken: () => string | null;
    onChange: (state: TargetState) => void;
    quickAnswerMs?: number;
}): ApiTargetController {
    const { cloudUrl, localUrl, probe, getToken, onChange } = opts;
    const quickAnswerMs = opts.quickAnswerMs ?? LOCAL_QUICK_ANSWER_MS;

    let state: TargetState = { target: "cloud", baseUrl: cloudUrl, ready: !localUrl };
    let rejectedToken: string | null = null;
    let inflight: Promise<void> | null = null;
    let markReady!: () => void;
    const ready = new Promise<void>((resolve) => (markReady = resolve));
    if (!localUrl) markReady();

    const set = (target: ApiTarget) => {
        const next: TargetState = {
            target,
            baseUrl: target === "local" && localUrl ? localUrl : cloudUrl,
            ready: true,
        };
        const changed = next.target !== state.target || !state.ready;
        state = next;
        markReady();
        if (changed) onChange(next);
    };

    const apply = (localUp: boolean) => {
        const token = getToken();
        const rejected = token !== null && token === rejectedToken;
        set(localUp && !rejected ? "local" : "cloud");
    };

    const recheck = (): Promise<void> => {
        if (!localUrl) return Promise.resolve();
        if (!inflight) {
            let settled = false;
            inflight = probe(localUrl)
                .catch(() => false)
                .then((up) => {
                    settled = true;
                    apply(up);
                })
                .finally(() => {
                    inflight = null;
                });
            // Don't keep callers waiting on a slow probe: use the cloud now and let the
            // probe switch back to the shop server if it answers later.
            setTimeout(() => {
                if (!settled) apply(false);
            }, quickAnswerMs);
        }
        const current = inflight;
        return Promise.race([
            current,
            new Promise<void>((resolve) => setTimeout(resolve, quickAnswerMs)),
        ]);
    };

    return {
        getState: () => state,
        ready,
        recheck,
        reportLocalFailure: () => (state.target === "local" ? recheck() : Promise.resolve()),
        reportLocalUnauthorized: (token) => {
            rejectedToken = token;
            if (state.target === "local") set("cloud");
        },
    };
}
