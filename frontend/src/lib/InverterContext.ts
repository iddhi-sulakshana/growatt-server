import { createContext, useContext } from "react";
import type { InverterInfo } from "./inverters";

/**
 * The inverter a part of the page is about. The status, totals and settings hooks read it,
 * so everything inside a provider shows and changes that one inverter.
 */
export const InverterContext = createContext<InverterInfo>({ sn: "", label: "Machine 1" });

export const useInverter = (): InverterInfo => useContext(InverterContext);
