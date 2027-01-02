import { Fan, ServerCrash, Thermometer, TriangleAlert } from "lucide-react";
import AnimatedNumber from "./AnimatedNumber";
import { getDeviceStatusService } from "@/service/growatt";
import { Handle, Position } from "@xyflow/react";
import {
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
} from "../ui/hover-card";
import LiveInverter from "../HoverCards/LiveInverter";
import { useInverterModalStore } from "@/lib/InverterModalStore";
import { useInverter } from "@/lib/InverterContext";
import { HEAT_NAME, HEAT_TEXT, heatLevel, hottestPart } from "@/lib/inverter-heat";

const InverterNode = () => {
    const { data } = getDeviceStatusService();
    const totalSolar = Number(data?.data?.panelPower ?? 0);
    const { sn } = useInverter();
    const openModal = useInverterModalStore((state) => state.openModal);
    const hottest = hottestPart(data?.data);
    const level = hottest && heatLevel(hottest.celsius);
    const fanSpeeds = [data?.data?.fanInverter, data?.data?.fanMppt].filter(Boolean).map(Number);

    return (
        <HoverCard>
            <HoverCardTrigger>
                <div className="flex flex-col items-center">
                    {/* Value */}
                    <div className="text-sm font-semibold text-center whitespace-nowrap">
                        <p className={`text-lg font-sans font-bold`}>
                            {totalSolar > 0 ? (
                                <AnimatedNumber
                                    value={totalSolar}
                                    decimals={0}
                                    suffix="W"
                                />
                            ) : (
                                <p className="text-red-500 italic">Offline</p>
                            )}
                        </p>
                    </div>
                    {/* Icon or Frequency Wave - click to open AC output source modal */}
                    <div
                        className="relative w-16 h-16 flex justify-center items-center cursor-pointer hover:opacity-80 transition-opacity"
                        onClick={(e) => {
                            e.stopPropagation();
                            openModal(sn);
                        }}
                    >
                        <ServerCrash className={`w-13 h-13 ${level === "hot" ? HEAT_TEXT.hot : "text-black-500"}`} />
                        {level === "hot" && (
                            <TriangleAlert
                                aria-hidden
                                className="absolute -bottom-1 -right-1 w-8 h-8 fill-red-600 text-white"
                            />
                        )}
                    </div>
                    <div className="text-sm font-semibold text-gray-700 dark:text-gray-300 text-center whitespace-nowrap">
                        <p className="text-xs">Inverter</p>
                    </div>
                    {/* Hottest part and faster fan. Outside the layout, so the side lines stay straight. */}
                    {hottest && level && (
                        <div
                            role="img"
                            aria-label={`Inverter temperature ${Math.round(hottest.celsius)} °C, ${HEAT_NAME[level]}`}
                            className="absolute top-full left-1/2 -translate-x-1/2 mt-2 flex items-center gap-2 whitespace-nowrap rounded-full border bg-background px-2 py-0.5 text-xs font-semibold tabular-nums"
                        >
                            <span className={`flex items-center gap-0.5 ${HEAT_TEXT[level]}`}>
                                <Thermometer className="w-3.5 h-3.5" />
                                {Math.round(hottest.celsius)} °C
                            </span>
                            {fanSpeeds.length > 0 && (
                                <span className="flex items-center gap-0.5 text-muted-foreground">
                                    <Fan className="w-3.5 h-3.5" />
                                    {Math.max(...fanSpeeds)}%
                                </span>
                            )}
                        </div>
                    )}
                    {/* Handles */}
                    {/* Top Input Handle */}
                    <Handle
                        type="target"
                        position={Position.Top}
                        id="top"
                        className="bg-green-500!"
                    />

                    {/* Bottom Input Handle */}
                    <Handle
                        type="target"
                        position={Position.Bottom}
                        id="bottom-target"
                        className="bg-blue-500!"
                    />

                    {/* Bottom Output Handle */}
                    <Handle
                        type="source"
                        position={Position.Bottom}
                        id="bottom"
                        className="bg-blue-500!"
                    />

                    {/* Left Input Handle */}
                    <Handle
                        type="target"
                        position={Position.Left}
                        id="left"
                        className="bg-red-500!"
                    />

                    {/* Right Output Handle */}
                    <Handle
                        type="source"
                        position={Position.Right}
                        id="right"
                        className="bg-yellow-500!"
                    />
                </div>
            </HoverCardTrigger>
            <HoverCardContent>
                <LiveInverter />
            </HoverCardContent>
        </HoverCard>
    );
};

export default InverterNode;
