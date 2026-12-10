"use client";

import { createContext, useContext } from "react";

export type ScannerToastVariant = "success" | "error" | "info";

interface ScannerToastContextValue {
  showToast: (message: string, variant?: ScannerToastVariant) => void;
}

export const ScannerToastContext = createContext<ScannerToastContextValue>({
  showToast: () => {},
});

export function useScannerToast(): ScannerToastContextValue {
  return useContext(ScannerToastContext);
}
