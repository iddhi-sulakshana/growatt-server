import type { InverterInfo } from "@/lib/inverters";

/** Picks the inverter to show where there's only room for one. */
const InverterSwitch = ({
    inverters,
    selected,
    onSelect,
}: {
    inverters: InverterInfo[];
    selected: string;
    onSelect: (sn: string) => void;
}) => (
    <div
        role="group"
        aria-label="Inverter"
        className="absolute top-4 left-4 z-40 flex rounded-full p-1 backdrop-blur-md bg-white/60 dark:bg-slate-900/50 border border-white/80 dark:border-white/10 shadow-sm"
    >
        {inverters.map(({ sn, label }) => (
            <button
                key={sn}
                type="button"
                aria-pressed={sn === selected}
                onClick={() => onSelect(sn)}
                className={`min-h-10 rounded-full px-4 text-sm font-medium transition-colors ${
                    sn === selected
                        ? "bg-primary text-primary-foreground"
                        : "text-slate-600 dark:text-slate-300"
                }`}
            >
                {label}
            </button>
        ))}
    </div>
);

export default InverterSwitch;
