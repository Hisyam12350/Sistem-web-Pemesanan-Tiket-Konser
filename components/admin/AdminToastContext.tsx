"use client";

import { createContext, useContext } from "react";

export type AdminToastVariant = "success" | "info" | "error";

interface AdminToastContextValue {
  showToast: (message: string, variant?: AdminToastVariant) => void;
}

export const AdminToastContext = createContext<AdminToastContextValue>({
  showToast: () => {},
});

export function useAdminToast(): AdminToastContextValue {
  return useContext(AdminToastContext);
}
