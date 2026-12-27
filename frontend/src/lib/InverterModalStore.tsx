import { create } from "zustand";

interface InverterModalState {
    /** Serial number of the inverter the pop-up is open for; null when closed. */
    openFor: string | null;
    openModal: (sn: string) => void;
    closeModal: () => void;
}

export const useInverterModalStore = create<InverterModalState>((set) => ({
    openFor: null,
    openModal: (sn) => set({ openFor: sn }),
    closeModal: () => set({ openFor: null }),
}));
