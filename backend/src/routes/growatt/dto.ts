import { z } from "zod";
import type { DeviceStatusData } from "@/types/types";

/** Which inverter a request is for. Left out: the first one (see findInverter). */
const inverterSn = z.string().trim().min(1).optional();

export const inverterRequestSchema = z.object({ sn: inverterSn });

/** `sn=A,B`: one live stream can carry several inverters. */
export const liveRequestSchema = z.object({
    sn: inverterSn.transform((value) =>
        value?.split(",").map((sn) => sn.trim()).filter(Boolean)
    ),
});

export type GrowattInverter = { sn: string };

export const historyDataRequestSchema = z.object({
    sn: inverterSn,
    startDate: z.string().min(1, "Start date is required"),
    endDate: z.string().min(1, "End date is required"),
    start: z.coerce
        .number()
        .min(0, "Start page number is required")
        .optional()
        .default(0),
});

export type HistoryDataRequest = z.infer<typeof historyDataRequestSchema>;

export type GrowattDeviceStatusResponse = DeviceStatusData | null;

export type GrowattReloginResponse = {
    connected: boolean;
    plantId: string | null;
    device: string | null;
};

export type GrowattSubscriptionStatusResponse = {
    connected: boolean;
    plantId: string | null;
    device: string | null;
};

export const plantFaultLogRequestSchema = z.object({
    sn: inverterSn,
    date: z.string().min(1, "Date is required"),
    toPageNum: z.coerce
        .number()
        .min(1, "To page number is required")
        .optional()
        .default(1),
});

export type PlantFaultLogRequest = z.infer<typeof plantFaultLogRequestSchema>;

export const setMaxChargeCurrentRequestSchema = z.object({
    sn: inverterSn,
    value: z.coerce
        .number()
        .int("Value must be an integer")
        .min(0, "Value must be greater than or equal to 0")
        .max(100, "Value must be less than or equal to 100"),
});

export type SetMaxChargeCurrentRequest = z.infer<
    typeof setMaxChargeCurrentRequestSchema
>;

export type SetMaxChargeCurrentResponse = {
    success: boolean;
    message: string;
};

export type GetMaxChargeCurrentResponse = {
    value: number;
};

/** AC output source: 0=SBU Priority, 1=Solar First, 2=Utility First, 3=SUB Priority */
export const setAcOutputSourceRequestSchema = z.object({
    sn: inverterSn,
    value: z.coerce
        .number()
        .int("Value must be an integer")
        .min(0, "Value must be 0-3")
        .max(3, "Value must be 0-3"),
});

export type SetAcOutputSourceRequest = z.infer<
    typeof setAcOutputSourceRequestSchema
>;

export type SetAcOutputSourceResponse = {
    success: boolean;
    message: string;
};

export type GetAcOutputSourceResponse = {
    value: number;
};

/** Charge source: 0=Solar First, 1=Solar and Utility, 2=Only Solar */
export const setChargeSourceRequestSchema = z.object({
    sn: inverterSn,
    value: z.coerce
        .number()
        .int("Value must be an integer")
        .min(0, "Value must be 0-2")
        .max(2, "Value must be 0-2"),
});

export type SetChargeSourceRequest = z.infer<
    typeof setChargeSourceRequestSchema
>;

export type SetChargeSourceResponse = {
    success: boolean;
    message: string;
};

export type GetChargeSourceResponse = {
    value: number;
};
