// The keys menu text is stored under. Apart from lib/text/menu.ts so lib/nav.ts can use them without a cycle.
export const rowKey = (key: string) => `menu.row.${key}`;
export const tabKey = (key: string) => `menu.tab.${key}`;
export const phoneKey = (key: string) => `menu.phone.${key}`;
export const groupKey = (group: string) => `menu.group.${group.toLowerCase().replace(/[^a-z]+/g, "-")}`;
