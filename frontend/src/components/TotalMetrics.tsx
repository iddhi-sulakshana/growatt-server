import { getTotalDataService } from "@/service/growatt";
import {
    Battery,
    BatteryFull,
    BatteryLow,
    BatteryMedium,
    Sun,
    UtilityPole,
    Zap,
    type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

const DISCHARGE_ICONS = [BatteryFull, BatteryMedium, BatteryLow, Battery];

// Format total: if >= 1000 kWh show "1Gw 234.5Kw", else "193.5Kw"
const formatTotal = (value: number): string => {
    if (value >= 1000) {
        const gWh = Math.floor(value / 1000);
        return `${gWh}Gw ${(value - gWh * 1000).toFixed(1)}Kw`;
    }
    return `${value.toFixed(1)}Kw`;
};

const Metric = ({
    label,
    Icon,
    iconClassName,
    today,
    total,
}: {
    label: string;
    Icon: LucideIcon;
    iconClassName: string;
    today: number;
    total: number;
}) => (
    <div className="min-w-0 rounded-2xl p-3 flex flex-col gap-1 font-mono text-foreground backdrop-blur-md bg-white/50 dark:bg-slate-900/30 border border-white/80 dark:border-white/10 shadow-xl">
        <div className="flex items-center gap-2">
            <Icon className={`w-6 h-6 shrink-0 ${iconClassName}`} />
            <p className="text-xs font-bold leading-tight">{label}</p>
        </div>
        <p className="text-2xl font-bold leading-tight">
            {today.toFixed(1)}
            <span className="text-xs font-semibold text-muted-foreground">
                {" "}
                kWh today
            </span>
        </p>
        <p className="text-xs font-semibold text-muted-foreground">
            <span className="text-foreground">{formatTotal(total)}</span> total
        </p>
    </div>
);

/** The energy totals of one inverter, as a strip under its diagram. */
const TotalMetrics = () => {
    const { data: totalData } = getTotalDataService();

    // Extract the actual device data from the response
    // Handle both DataResponse structure (totalData.data) and direct json structure (totalData.json)
    const deviceData = totalData?.data || (totalData as any)?.json || null;

    // Helper function to get value from deviceData
    const getValue = (field: string): number => {
        return deviceData
            ? parseFloat(
                  String(deviceData[field as keyof typeof deviceData] || "0")
              )
            : 0;
    };

    const [dischargeIconIndex, setDischargeIconIndex] = useState(0);

    useEffect(() => {
        const interval = setInterval(() => {
            setDischargeIconIndex((prev) => (prev + 1) % DISCHARGE_ICONS.length);
        }, 500); // Cycle every 500ms

        return () => clearInterval(interval);
    }, []);

    return (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
            <Metric
                label="Solar Output"
                Icon={Sun}
                iconClassName="text-teal-500 dark:text-teal-400 animate-spin [animation-duration:6s]"
                today={getValue("epvToday")}
                total={getValue("epvTotal")}
            />
            <Metric
                label="Discharging"
                Icon={DISCHARGE_ICONS[dischargeIconIndex]}
                iconClassName="text-blue-500 dark:text-blue-400"
                today={getValue("eDischargeToday")}
                total={getValue("eDischargeTotal")}
            />
            <Metric
                label="Imported from Grid"
                Icon={UtilityPole}
                iconClassName="text-red-500 dark:text-red-400 animate-pulse"
                today={getValue("eToUserToday")}
                total={getValue("eToUserTotal")}
            />
            <Metric
                label="Load Consumption"
                Icon={Zap}
                iconClassName="text-orange-500 dark:text-orange-400 animate-pulse"
                today={getValue("useEnergyToday")}
                total={getValue("useEnergyTotal")}
            />
        </div>
    );
};

export default TotalMetrics;
