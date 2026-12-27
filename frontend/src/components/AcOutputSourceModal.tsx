import { useEffect, useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogClose,
} from "./ui/dialog";
import { Button } from "./ui/button";
import InverterName from "./InverterName";
import {
    getAcOutputSourceService,
    useSetAcOutputSource,
} from "@/service/growatt";
import { Loader2, BatteryCharging, SunMedium, PlugZap, Shuffle } from "lucide-react";
import { useInverterModalStore } from "@/lib/InverterModalStore";
import { useInverter } from "@/lib/InverterContext";

const AC_OUTPUT_OPTIONS = [
    { value: 0, label: "SBU Priority", Icon: BatteryCharging },
    { value: 1, label: "Solar First", Icon: SunMedium },
    { value: 2, label: "Utility First", Icon: PlugZap },
    { value: 3, label: "SUB Priority", Icon: Shuffle },
] as const;

const AcOutputSourceModal = () => {
    const { sn } = useInverter();
    const isOpen = useInverterModalStore((state) => state.openFor === sn);
    const closeModal = useInverterModalStore((state) => state.closeModal);
    const setAcOutputSource = useSetAcOutputSource();
    const [isSetting, setIsSetting] = useState(false);
    const { data, refetch } = getAcOutputSourceService();
    const [currentValue, setCurrentValue] = useState<number | null>(null);

    // Silently refetch when modal opens; keep showing last known value
    useEffect(() => {
        if (isOpen) {
            refetch();
        }
    }, [isOpen, refetch]);

    // Sync from server data whenever it arrives (background confirmation)
    useEffect(() => {
        if (data?.data?.value !== undefined) {
            setCurrentValue(data.data.value);
        }
    }, [data?.data?.value]);

    const handleSetValue = async (value: number) => {
        const previousValue = currentValue;
        setCurrentValue(value); // optimistic update
        setIsSetting(true);
        try {
            await setAcOutputSource.mutateAsync(value);
            closeModal();
        } catch {
            setCurrentValue(previousValue); // revert on error
        } finally {
            setIsSetting(false);
        }
    };

    const isDisabled = isSetting || setAcOutputSource.isPending;

    return (
        <Dialog open={isOpen} onOpenChange={closeModal}>
            <DialogContent className="sm:max-w-md">
                <DialogClose onClose={closeModal} />
                <DialogHeader>
                    <DialogTitle>AC Output Source</DialogTitle>
                    <InverterName />
                </DialogHeader>
                <div className="space-y-4">
                    {currentValue !== null && (
                        <div className="text-center text-sm text-muted-foreground">
                            Current value:{" "}
                            <strong>
                                {AC_OUTPUT_OPTIONS.find((o) => o.value === currentValue)?.label}{" "}
                                ({currentValue})
                            </strong>
                        </div>
                    )}
                    <p className="text-sm text-muted-foreground">
                        Choose the AC output source priority for the inverter.
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                        {AC_OUTPUT_OPTIONS.map(({ value, label, Icon }) => {
                            const isActive = currentValue === value;
                            return (
                                <Button
                                    key={value}
                                    onClick={() => handleSetValue(value)}
                                    disabled={isDisabled}
                                    variant={isActive ? "default" : "outline"}
                                    className="h-auto py-3 px-4 flex flex-col items-start justify-start gap-1 hover:bg-accent text-left"
                                >
                                    <div className="flex items-center gap-2">
                                        <Icon className="h-4 w-4" />
                                        <span className="font-medium">{label}</span>
                                    </div>
                                </Button>
                            );
                        })}
                    </div>
                    {isDisabled && (
                        <div className="flex items-center justify-center text-sm text-muted-foreground">
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Setting...
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default AcOutputSourceModal;
