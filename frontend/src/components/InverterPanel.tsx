import { useInverter } from "@/lib/InverterContext";
import LiveSourceBadge from "./LiveSourceBadge";
import SystemDiagram from "./SystemDiagram";
import TotalMetrics from "./TotalMetrics";

/**
 * One inverter: its power flow, where the numbers come from, and its totals. The diagram
 * keeps a readable height; on a short screen (a phone held sideways) the page scrolls.
 */
const InverterPanel = () => {
    const { sn, label } = useInverter();
    return (
        <section
            aria-label={label}
            className="flex flex-col gap-2 min-w-0 md:h-full"
        >
            <div className="flex flex-col md:flex-1 rounded-2xl backdrop-blur-md bg-white/50 dark:bg-slate-900/30 border border-white/80 dark:border-white/10 shadow-2xl overflow-hidden">
                <div className="flex items-center gap-2 px-3 pt-3">
                    {/* On a phone the switch above says which one this is */}
                    <h2
                        className="sr-only md:not-sr-only text-sm font-semibold text-slate-700 dark:text-slate-200"
                        title={sn || undefined}
                    >
                        {label}
                    </h2>
                    <LiveSourceBadge />
                </div>
                <div className="aspect-square w-full md:aspect-auto md:flex-1 md:min-h-72">
                    <SystemDiagram />
                </div>
            </div>
            <TotalMetrics />
        </section>
    );
};

export default InverterPanel;
