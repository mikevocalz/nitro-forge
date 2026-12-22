// Only the browser entry points call these. Keep DOM library declarations out of the native build.
declare const location: { replace(url: string): void; assign(url: string): void };

const base = (process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '');
export const wordCraftWebEntry = base + '/engines/wordcraft/index.html';
export const openWebQuill = () => location.replace(base + '/wordcraft');
export const returnToWebSuite = () => location.assign(base + '/');
