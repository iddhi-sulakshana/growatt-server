import { useInverter } from "@/lib/InverterContext";

/** Which inverter a settings pop-up changes. */
const InverterName = () => {
    const { sn, label } = useInverter();
    return (
        <p className="text-sm text-muted-foreground">
            <strong className="text-foreground">{label}</strong>
            {sn && <span className="font-mono"> · {sn}</span>}
        </p>
    );
};

export default InverterName;
