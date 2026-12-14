import pilots from "./pilots.json";

export const siteUrl = (import.meta as ImportMeta & { env?: { VITE_SITE_URL?: string } }).env?.VITE_SITE_URL?.replace(/\/$/, "");
export const productionSite = siteUrl === "https://emfont.com";
export const pilotInfo = (id: string) => (productionSite ? pilots.find(p => p.id === id) : undefined);
