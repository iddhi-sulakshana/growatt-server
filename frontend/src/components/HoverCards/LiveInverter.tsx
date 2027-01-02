import { getDeviceStatusService } from "@/service/growatt";
import AnimatedNumber from "../CustomNodes/AnimatedNumber";
import { HEAT_TEXT, heatLevel, partTemperatures } from "@/lib/inverter-heat";

const LiveInverter = () => {
    const { data: deviceStatus } = getDeviceStatusService();
    const fans = [
        { label: "Inverter Fan", speed: deviceStatus?.data?.fanInverter },
        { label: "Solar Charger Fan", speed: deviceStatus?.data?.fanMppt },
    ].filter((fan) => fan.speed);
    return (
        <div className="flex flex-col items-center justify-center">
            <div className="flex flex-col items-center justify-start w-full p-2 h-full">
                <div className="w-full h-full flex items-center justify-between">
                    <p className="text-xs">Inverter Load</p>
                    <p className={`text-lg font-mono font-bold`}>
                        <AnimatedNumber
                            value={Number(deviceStatus?.data?.loadPrecent || 0)}
                            decimals={0}
                            suffix="%"
                        />
                    </p>
                </div>
                <div className="w-full h-full flex items-center justify-between">
                    <p className="text-xs">Inverter Current </p>
                    <p className={`text-lg font-mono font-bold`}>
                        <AnimatedNumber
                            value={Number(deviceStatus?.data?.iTotal || 0)}
                            decimals={1}
                            suffix="A"
                        />
                    </p>
                </div>
                <div className="w-full h-full flex items-center justify-between">
                    <p className="text-xs">Apparent Power</p>
                    <p className={`text-lg font-mono font-bold`}>
                        <AnimatedNumber
                            value={Number(deviceStatus?.data?.rateVA || 0)}
                            decimals={2}
                            suffix="VA"
                        />
                    </p>
                </div>
                {partTemperatures(deviceStatus?.data).map(({ label, celsius }) => (
                    <div key={label} className="w-full h-full flex items-center justify-between">
                        <p className="text-xs">{label} Temp</p>
                        <p className={`text-lg font-mono font-bold ${HEAT_TEXT[heatLevel(celsius)]}`}>
                            {celsius.toFixed(0)}{" "}
                            <span className="font-semibold text-xs">°C</span>
                        </p>
                    </div>
                ))}
                {fans.map(({ label, speed }) => (
                    <div key={label} className="w-full h-full flex items-center justify-between">
                        <p className="text-xs">{label}</p>
                        <p className="text-lg font-mono font-bold">
                            {speed} <span className="font-semibold text-xs">%</span>
                        </p>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default LiveInverter;
