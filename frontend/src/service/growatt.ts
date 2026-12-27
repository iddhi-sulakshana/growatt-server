import {
    getDeviceStatusApi,
    getInvertersApi,
    getTotalDataApi,
    getHistoryDataApi,
    getMaxChargeCurrentApi,
    getAcOutputSourceApi,
    getChargeSourceApi,
    setMaxChargeCurrentApi,
    setAcOutputSourceApi,
    setChargeSourceApi,
} from "@/api/growatt";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import type { DeviceHistoryData } from "@/types/growatt";
import { useLiveConnectionStore } from "@/lib/LiveConnectionStore";
import { useInverter } from "@/lib/InverterContext";
import { labelInverters } from "@/lib/inverters";

/** The inverters to show, labelled and in display order. */
export const getInvertersService = () => {
    return useQuery({
        queryKey: ["inverters"],
        queryFn: getInvertersApi,
        select: labelInverters,
        // One can turn up later, e.g. when the Growatt cloud is back.
        refetchInterval: 5 * 60 * 1000,
    });
};

// The hooks below are about the inverter of the InverterContext they're used in.

export const getDeviceStatusService = () => {
    const { sn } = useInverter();
    const liveConnected = useLiveConnectionStore((state) => state.connected);
    return useQuery({
        queryKey: ["device-status", sn],
        queryFn: () => getDeviceStatusApi(sn),
        // The live stream (useLiveDeviceStatus) pushes updates; poll every 5 s only
        // while it's disconnected.
        refetchInterval: liveConnected ? false : 5000,
    });
};

export const getTotalDataService = () => {
    const { sn } = useInverter();
    return useQuery({
        queryKey: ["total-data", sn],
        queryFn: () => getTotalDataApi(sn),
        // Refetch every 5 minutes
        refetchInterval: 5 * 60 * 1000,
    });
};

const fetchAllHistoryData = async (params: {
    startDate: string;
    endDate: string;
}): Promise<DeviceHistoryData[]> => {
    const allData: DeviceHistoryData[] = [];
    let currentStart = 0;
    let hasMore = true;

    while (hasMore) {
        const response = await getHistoryDataApi({
            startDate: params.startDate,
            endDate: params.endDate,
            start: currentStart,
        });

        if (response.data) {
            allData.push(...response.data.datas);
            hasMore = response.data.haveNext;
            currentStart = response.data.start;
        } else {
            hasMore = false;
        }
    }

    return allData;
};

export const getHistoryDataService = (
    params: { startDate: string; endDate: string },
    enabled: boolean,
) => {
    return useQuery({
        queryKey: ["history-data", params.startDate, params.endDate],
        queryFn: () => fetchAllHistoryData(params),
        enabled: enabled && !!params.startDate && !!params.endDate,
    });
};

/**
 * A setting read from the inverter. Only fetched by the pop-up's refetch() when it opens:
 * the backend sends the Growatt cloud one request at a time, so reading every setting of
 * every inverter on page load would hold up the live numbers. Gives up after a few tries
 * for the same reason (the inverter may be offline).
 */
const useInverterSetting = (
    name: string,
    read: (sn: string) => ReturnType<typeof getMaxChargeCurrentApi>,
) => {
    const { sn } = useInverter();
    return useQuery({
        queryKey: [name, sn],
        queryFn: () => read(sn),
        enabled: false,
        retry: 2,
        staleTime: Infinity,
        gcTime: Infinity,
    });
};

export const getMaxChargeCurrentService = () =>
    useInverterSetting("max-charge-current", getMaxChargeCurrentApi);

export const getAcOutputSourceService = () =>
    useInverterSetting("ac-output-source", getAcOutputSourceApi);

export const getChargeSourceService = () =>
    useInverterSetting("charge-source", getChargeSourceApi);

export const useSetMaxChargeCurrent = () => {
    const queryClient = useQueryClient();
    const { sn, label } = useInverter();

    return useMutation({
        mutationFn: (value: number) => setMaxChargeCurrentApi(sn, value),
        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ["max-charge-current", sn],
            });
            toast.success(`${label}: max charge current set successfully`);
        },
        onError: (error: any) => {
            toast.error(
                error?.response?.data?.message ||
                    `${label}: failed to set max charge current`,
            );
        },
    });
};

export const useSetAcOutputSource = () => {
    const { sn, label } = useInverter();

    return useMutation({
        mutationFn: (value: number) => setAcOutputSourceApi(sn, value),
        onSuccess: () => {
            toast.success(`${label}: AC output source set successfully`);
        },
        onError: (error: any) => {
            toast.error(
                error?.response?.data?.message ||
                    `${label}: failed to set AC output source`,
            );
        },
    });
};

export const useSetChargeSource = () => {
    const { sn, label } = useInverter();

    return useMutation({
        mutationFn: (value: number) => setChargeSourceApi(sn, value),
        onSuccess: () => {
            toast.success(`${label}: charge source set successfully`);
        },
        onError: (error: any) => {
            toast.error(
                error?.response?.data?.message ||
                    `${label}: failed to set charge source`,
            );
        },
    });
};
