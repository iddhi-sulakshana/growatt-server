import { useCallback, useSyncExternalStore } from "react";

/** Below Tailwind's `md`: one inverter at a time instead of side by side. */
export const PHONE_QUERY = "(max-width: 767.98px)";

export function useMediaQuery(query: string): boolean {
    const subscribe = useCallback(
        (onChange: () => void) => {
            const media = window.matchMedia(query);
            media.addEventListener("change", onChange);
            return () => media.removeEventListener("change", onChange);
        },
        [query],
    );
    return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}
