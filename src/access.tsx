import { createContext, useContext } from "react";
export const AccessContext = createContext<{
  team: boolean;
  role?: string;
  userId?: string;
  permissions: string[];
}>({
  team: false,
  permissions: [
    "read",
    "execute",
    "edit",
    "settings",
    "team",
    "keys",
    "export",
  ],
});
export const useAccess = () => useContext(AccessContext);
