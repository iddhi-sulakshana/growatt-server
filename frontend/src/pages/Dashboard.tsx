import { useState } from "react";
import { Loader2 } from "lucide-react";
import InverterPanel from "@/components/InverterPanel";
import InverterSwitch from "@/components/InverterSwitch";
import ActionButton from "@/components/ActionButton";
import BatteryMaxChargeModal from "@/components/BatteryMaxChargeModal";
import AcOutputSourceModal from "@/components/AcOutputSourceModal";
import ChargeSourceModal from "@/components/ChargeSourceModal";
import { InverterContext } from "@/lib/InverterContext";
import { defaultInverter } from "@/lib/inverters";
import { PHONE_QUERY, useMediaQuery } from "@/lib/useMediaQuery";
import { getInvertersService } from "@/service/growatt";
import { useLiveDeviceStatus } from "@/service/live";

const Dashboard = () => {
    const { data: inverters = [], failureCount } = getInvertersService();
    useLiveDeviceStatus(inverters.map((inverter) => inverter.sn));

    // Side by side when there's room; on a phone one at a time, with a switch.
    const isPhone = useMediaQuery(PHONE_QUERY);
    const [selectedSn, setSelectedSn] = useState<string | null>(null);
    const selected =
        inverters.find((inverter) => inverter.sn === selectedSn) ??
        defaultInverter(inverters);
    const shown = isPhone && selected ? [selected] : inverters;

    return (
        <main className="bg-gradient-to-br from-slate-100 via-blue-50 to-indigo-100 dark:from-slate-950 dark:via-blue-950 dark:to-indigo-950 min-h-screen h-screen w-screen flex md:items-center md:justify-center overflow-y-auto relative">
            {/* Ambient glow orbs */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-32 -right-32 w-96 h-96 bg-blue-400/20 dark:bg-blue-500/15 rounded-full blur-3xl" />
                <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-emerald-400/15 dark:bg-emerald-500/10 rounded-full blur-3xl" />
                <div className="absolute top-1/2 left-1/3 w-64 h-64 bg-violet-400/10 dark:bg-violet-500/8 rounded-full blur-3xl" />
            </div>
            <ActionButton />
            {isPhone && selected && inverters.length > 1 && (
                <InverterSwitch
                    inverters={inverters}
                    selected={selected.sn}
                    onSelect={setSelectedSn}
                />
            )}
            {/* Outside the panels: their backdrop blur would trap the pop-ups inside them */}
            {inverters.map((inverter) => (
                <InverterContext key={inverter.sn} value={inverter}>
                    <BatteryMaxChargeModal />
                    <AcOutputSourceModal />
                    <ChargeSourceModal />
                </InverterContext>
            ))}
            <div className="grid grid-cols-1 md:auto-cols-fr md:grid-flow-col md:grid-cols-none content-start md:content-stretch h-full w-full gap-2 p-4 pt-20 md:pt-4 relative z-10">
                {shown.map((inverter) => (
                    <InverterContext key={inverter.sn} value={inverter}>
                        <InverterPanel />
                    </InverterContext>
                ))}
                {inverters.length === 0 && (
                    <p
                        role="status"
                        className="flex items-center justify-center gap-2 text-sm text-muted-foreground"
                    >
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {failureCount > 0
                            ? "Can't get the inverters yet. Trying again…"
                            : "Loading the inverters…"}
                    </p>
                )}
            </div>
        </main>
    );
};

export default Dashboard;
