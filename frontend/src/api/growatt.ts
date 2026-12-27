import { isAxiosError } from "axios";
import ApiClient from "@/lib/ApiClient";
import { snParam } from "@/lib/inverters";
import type { DataResponse } from "@/types/api-contract";
import type {
    DeviceHistoryDataList,
    DeviceTotalData,
    GrowattDeviceStatusResponse,
    GrowattReloginResponse,
    HistoryDataRequest,
} from "@/types/growatt";

/**
 * The inverters to show, in order. A backend from before there were several has no such
 * route: that counts as one inverter without a serial number.
 */
export const getInvertersApi = async (): Promise<{ sn: string }[]> => {
    try {
        const response =
            await ApiClient.get<DataResponse<{ sn: string }[]>>(
                "/growatt/inverters"
            );
        return response.data.data;
    } catch (error) {
        if (isAxiosError(error) && error.response?.status === 404) {
            return [{ sn: "" }];
        }
        throw error;
    }
};

export const getDeviceStatusApi = async (sn: string) => {
    const response = await ApiClient.get<
        DataResponse<GrowattDeviceStatusResponse>
    >("/growatt/device-status", { params: snParam(sn) });

    return response.data;
};

export const getTotalDataApi = async (sn: string) => {
    const response = await ApiClient.get<DataResponse<DeviceTotalData>>(
        "/growatt/total-data",
        { params: snParam(sn) }
    );

    return response.data;
};

export const getHistoryDataApi = async (payload: HistoryDataRequest) => {
    const response = await ApiClient.get<DataResponse<DeviceHistoryDataList>>(
        "/growatt/history-data",
        {
            params: payload,
        }
    );

    return response.data;
};

export const getMaxChargeCurrentApi = async (sn: string) => {
    const response = await ApiClient.get<DataResponse<{ value: number }>>(
        "/growatt/inverter-settings/max-charge-current",
        { params: snParam(sn) }
    );

    return response.data;
};

export const getAcOutputSourceApi = async (sn: string) => {
    const response = await ApiClient.get<DataResponse<{ value: number }>>(
        "/growatt/inverter-settings/ac-output-source",
        { params: snParam(sn) }
    );

    return response.data;
};

export const setMaxChargeCurrentApi = async (sn: string, value: number) => {
    const response = await ApiClient.post<
        DataResponse<{ success: boolean; message: string }>
    >("/growatt/inverter-settings/max-charge-current", {
        ...snParam(sn),
        value,
    });

    return response.data;
};

/** AC output source: 0=SBU Priority, 1=Solar First, 2=Utility First, 3=SUB Priority */
export const setAcOutputSourceApi = async (sn: string, value: number) => {
    const response = await ApiClient.post<
        DataResponse<{ success: boolean; message: string }>
    >("/growatt/inverter-settings/ac-output-source", {
        ...snParam(sn),
        value,
    });

    return response.data;
};

export const getChargeSourceApi = async (sn: string) => {
    const response = await ApiClient.get<DataResponse<{ value: number }>>(
        "/growatt/inverter-settings/charge-source",
        { params: snParam(sn) }
    );

    return response.data;
};

/** Charge source: 0=Solar First, 1=Solar and Utility, 2=Only Solar */
export const setChargeSourceApi = async (sn: string, value: number) => {
    const response = await ApiClient.post<
        DataResponse<{ success: boolean; message: string }>
    >("/growatt/inverter-settings/charge-source", {
        ...snParam(sn),
        value,
    });

    return response.data;
};

export const reloginGrowattApi = async () => {
    const response = await ApiClient.post<
        DataResponse<GrowattReloginResponse>
    >("/growatt/relogin");

    return response.data;
};
