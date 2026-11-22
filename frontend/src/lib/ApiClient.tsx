import axios from "axios";
import { useAuthStore } from "./AuthStore";
import { apiTarget, LOCAL_API_URL, useApiTargetStore } from "./ApiTargetStore";
import { isLocalFailureStatus, LOCAL_FETCH_OPTIONS } from "./api-target";

const ApiClient = axios.create({
    baseURL: import.meta.env.VITE_API_URL,
});

ApiClient.interceptors.request.use(async (config) => {
    // Send each request to the shop server or the cloud, whichever is current.
    await apiTarget.ready;
    const { target, baseUrl } = useApiTargetStore.getState();
    config.baseURL = baseUrl;
    if (target === "local") {
        // Only fetch can carry Chrome's local-network flag (XHR can't), and without it
        // the HTTPS app may not call the shop server's http:// address.
        config.adapter = "fetch";
        config.fetchOptions = { ...config.fetchOptions, ...LOCAL_FETCH_OPTIONS };
    }

    const token = useAuthStore.getState().token;
    if (token) {
        config.headers["Authorization"] = `Bearer ${token}`;
    }
    // config.headers["ngrok-skip-browser-warning"] = "true";
    return config;
});

ApiClient.interceptors.response.use(
    (response) => response,
    (error) => {
        const status: number | undefined = error.response?.status;
        const isLogin = error.config?.url === "/auth/login";
        // Where this request went, not where requests go now: the target may have
        // switched while it was in flight.
        const fromLocal = !!LOCAL_API_URL && error.config?.baseURL === LOCAL_API_URL;

        if (fromLocal && isLocalFailureStatus(status)) {
            // The shop server may be gone (left the LAN, server down): recheck it. The
            // query's retry then goes wherever the recheck lands.
            apiTarget.reportLocalFailure();
        } else if (fromLocal && status === 401 && !isLogin) {
            // The shop server doesn't accept this session (its JWT_SECRET differs from
            // the cloud's): keep the session and use the cloud instead of logging out.
            const token = useAuthStore.getState().token;
            if (token) apiTarget.reportLocalUnauthorized(token);
        } else if (status === 401 && !isLogin) {
            // Token expired or invalid, logout user
            useAuthStore.getState().logout();
        }
        return Promise.reject(error);
    }
);

export default ApiClient;
