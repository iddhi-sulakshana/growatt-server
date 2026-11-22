import { expect, test } from "bun:test";
import {
    createApiTargetController,
    isLocalFailureStatus,
    probeLocalApi,
    type TargetState,
} from "../src/lib/api-target";

const LOCAL = "http://growatt.lan/api/v1";
const CLOUD = "https://growatt-server.onrender.com/api/v1";

// What http://growatt.lan/api/v1/health answers (trimmed numbers, same shape).
const HEALTH_BODY = {
    status: 200,
    message: "Server is running",
    data: {
        status: "OK",
        message: "Server is running",
        timestamp: "2026-11-22T10:06:31.289Z",
        uptime: 616790.66,
        memoryUsage: { totalMemory: 4010127360, freeMemory: 1138810880, usedMemory: 2871275520 },
        cpuUsage: { user: 3836804242, system: 342390884 },
        dependencies: { growatt: { status: "OK", message: "Growatt connection is established" } },
        database: { status: "OK", message: "Database is not running" },
    },
};

type Call = { url: string; init: RequestInit & { targetAddressSpace?: string } };

function recordingFetch(respond: () => Promise<Response>) {
    const calls: Call[] = [];
    const fetchImpl = (url: string, init: RequestInit) => {
        calls.push({ url, init });
        return respond();
    };
    return { calls, fetchImpl };
}

// ---- probeLocalApi -------------------------------------------------------------

test("the shop server is up when its health check answers", async () => {
    const { calls, fetchImpl } = recordingFetch(async () => Response.json(HEALTH_BODY));
    expect(await probeLocalApi(LOCAL, { fetchImpl })).toBe(true);
    expect(calls.map((c) => c.url)).toEqual(["http://growatt.lan/api/v1/health"]);
});

test("the probe is marked as a local-network request, so Chrome lets an HTTPS page reach http://", async () => {
    const { calls, fetchImpl } = recordingFetch(async () => Response.json(HEALTH_BODY));
    await probeLocalApi(LOCAL, { fetchImpl });
    expect(calls[0].init.targetAddressSpace).toBe("local");
});

test("another app on the same host (404) is not the shop server", async () => {
    const { fetchImpl } = recordingFetch(async () => new Response("", { status: 404 }));
    expect(await probeLocalApi(LOCAL, { fetchImpl })).toBe(false);
});

test("a 200 that isn't the Growatt API (an HTML page) is not the shop server", async () => {
    const { fetchImpl } = recordingFetch(
        async () => new Response("<!doctype html><title>Store System</title>", { status: 200 })
    );
    expect(await probeLocalApi(LOCAL, { fetchImpl })).toBe(false);
});

test("a blocked or unreachable host is down", async () => {
    const { fetchImpl } = recordingFetch(async () => {
        throw new TypeError("Failed to fetch");
    });
    expect(await probeLocalApi(LOCAL, { fetchImpl })).toBe(false);
});

test("a probe that never answers gives up after its timeout", async () => {
    const fetchImpl = (_url: string, init: RequestInit) =>
        new Promise<Response>((_, reject) => {
            init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        });
    const started = Date.now();
    expect(await probeLocalApi(LOCAL, { fetchImpl, timeoutMs: 30 })).toBe(false);
    expect(Date.now() - started).toBeLessThan(1000);
});

// ---- isLocalFailureStatus ------------------------------------------------------

test("no response or a 5xx from the shop server means it may be gone; 4xx does not", () => {
    expect(isLocalFailureStatus(undefined)).toBe(true);
    expect(isLocalFailureStatus(500)).toBe(true);
    expect(isLocalFailureStatus(502)).toBe(true);
    expect(isLocalFailureStatus(401)).toBe(false);
    expect(isLocalFailureStatus(404)).toBe(false);
    expect(isLocalFailureStatus(200)).toBe(false);
});

// ---- createApiTargetController -------------------------------------------------

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
}

function setup(opts: {
    localUrl?: string;
    probe: () => Promise<boolean>;
    token?: () => string | null;
    quickAnswerMs?: number;
}) {
    let probes = 0;
    const changes: TargetState[] = [];
    const controller = createApiTargetController({
        cloudUrl: CLOUD,
        localUrl: opts.localUrl,
        probe: () => {
            probes++;
            return opts.probe();
        },
        getToken: opts.token ?? (() => "token-a"),
        onChange: (state) => changes.push(state),
        quickAnswerMs: opts.quickAnswerMs ?? 1000,
    });
    return { controller, changes, probeCount: () => probes };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

test("without a local URL it is ready at once on the cloud and never probes", async () => {
    const { controller, probeCount } = setup({ localUrl: undefined, probe: async () => true });
    await controller.recheck();
    await controller.ready;
    expect(controller.getState()).toEqual({ target: "cloud", baseUrl: CLOUD, ready: true });
    expect(probeCount()).toBe(0);
});

test("uses the shop server when it answers", async () => {
    const { controller } = setup({ localUrl: LOCAL, probe: async () => true });
    controller.recheck();
    await controller.ready;
    expect(controller.getState()).toEqual({ target: "local", baseUrl: LOCAL, ready: true });
});

test("uses the cloud when the shop server doesn't answer", async () => {
    const { controller } = setup({ localUrl: LOCAL, probe: async () => false });
    controller.recheck();
    await controller.ready;
    expect(controller.getState()).toEqual({ target: "cloud", baseUrl: CLOUD, ready: true });
});

test("a slow probe falls back to the cloud, then switches when the shop server answers", async () => {
    // e.g. Chrome holding the request while its "allow local network access" prompt is up
    const answer = deferred<boolean>();
    const { controller } = setup({ localUrl: LOCAL, probe: () => answer.promise, quickAnswerMs: 10 });
    await controller.recheck();
    expect(controller.getState()).toEqual({ target: "cloud", baseUrl: CLOUD, ready: true });

    answer.resolve(true);
    await flush();
    expect(controller.getState().target).toBe("local");
});

test("a failure on the shop server rechecks it and moves to the cloud when it's gone", async () => {
    let up = true;
    const { controller } = setup({ localUrl: LOCAL, probe: async () => up });
    await controller.recheck();
    expect(controller.getState().target).toBe("local");

    up = false;
    await controller.reportLocalFailure();
    expect(controller.getState()).toEqual({ target: "cloud", baseUrl: CLOUD, ready: true });
});

test("a session the shop server rejects moves to the cloud and stays there for that token", async () => {
    const { controller } = setup({ localUrl: LOCAL, probe: async () => true, token: () => "token-a" });
    await controller.recheck();
    expect(controller.getState().target).toBe("local");

    controller.reportLocalUnauthorized("token-a");
    expect(controller.getState().target).toBe("cloud");

    await controller.recheck();
    expect(controller.getState().target).toBe("cloud");
});

test("after a new login the shop server is tried again", async () => {
    let token = "token-a";
    const { controller } = setup({ localUrl: LOCAL, probe: async () => true, token: () => token });
    await controller.recheck();
    controller.reportLocalUnauthorized("token-a");

    token = "token-b";
    await controller.recheck();
    expect(controller.getState().target).toBe("local");
});

test("overlapping rechecks share one probe", async () => {
    const answer = deferred<boolean>();
    const { controller, probeCount } = setup({ localUrl: LOCAL, probe: () => answer.promise });
    const first = controller.recheck();
    const second = controller.recheck();
    answer.resolve(true);
    await Promise.all([first, second]);
    expect(probeCount()).toBe(1);
});

test("onChange fires only when the target actually changes", async () => {
    const { controller, changes } = setup({ localUrl: LOCAL, probe: async () => true });
    await controller.recheck();
    await controller.recheck();
    expect(changes).toEqual([{ target: "local", baseUrl: LOCAL, ready: true }]);
});
