
const ART_ROCKET = "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b3a5c"/><stop offset="1" stop-color="#08131f"/></linearGradient><linearGradient id="body" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8f4ff"/><stop offset="1" stop-color="#9fb9cc"/></linearGradient><linearGradient id="fire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd166"/><stop offset="0.6" stop-color="#ff7b3d"/><stop offset="1" stop-color="#ff3d6e"/></linearGradient></defs><rect width="96" height="96" rx="20" fill="url(#bg)"/><circle cx="48" cy="42" r="26" fill="none" stroke="rgba(103,215,255,0.22)" stroke-dasharray="4 6"/><path d="M48 16c11 8 16 20 16 33 0 6-2 11-5 15H37c-3-4-5-9-5-15 0-13 5-25 16-33z" fill="url(#body)" stroke="#67d7ff" stroke-width="2"/><circle cx="48" cy="38" r="7" fill="#0b2030" stroke="#67d7ff" stroke-width="2"/><path d="M37 56l-9 12 12-3z" fill="#ff7b3d"/><path d="M59 56l9 12-12-3z" fill="#ff7b3d"/><path d="M43 66h10l-5 20z" fill="url(#fire)"/></svg>`);
const ART_GAMEPAD = "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a1b4d"/><stop offset="1" stop-color="#0b0817"/></linearGradient><linearGradient id="pad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7b5cff"/><stop offset="1" stop-color="#3d2a9c"/></linearGradient></defs><rect width="96" height="96" rx="20" fill="url(#bg)"/><rect x="16" y="34" width="64" height="34" rx="17" fill="url(#pad)" stroke="#b9a8ff" stroke-width="2"/><rect x="27" y="47" width="12" height="4" rx="2" fill="#e9e2ff"/><rect x="31" y="43" width="4" height="12" rx="2" fill="#e9e2ff"/><circle cx="65" cy="45" r="4" fill="#ffd166"/><circle cx="72" cy="52" r="4" fill="#7ef0c4"/><circle cx="58" cy="52" r="4" fill="#ff6b6b"/></svg>`);
const ART_HOURS = "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#123a2f"/><stop offset="1" stop-color="#07130f"/></linearGradient><linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7ef0c4"/><stop offset="1" stop-color="#2f9e7a"/></linearGradient></defs><rect width="96" height="96" rx="20" fill="url(#bg)"/><circle cx="48" cy="48" r="27" fill="none" stroke="rgba(126,240,196,0.2)" stroke-width="8"/><circle cx="48" cy="48" r="27" fill="none" stroke="url(#ring)" stroke-width="8" stroke-dasharray="120 50" stroke-linecap="round" transform="rotate(-90 48 48)"/><path d="M48 30v20l13 8" fill="none" stroke="#e9fff8" stroke-width="4" stroke-linecap="round"/><circle cx="48" cy="48" r="3" fill="#e9fff8"/></svg>`);
const ART_COLLECTION = "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a2a12"/><stop offset="1" stop-color="#120c05"/></linearGradient><linearGradient id="box" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffbf69"/><stop offset="1" stop-color="#c07b1f"/></linearGradient></defs><rect width="96" height="96" rx="20" fill="url(#bg)"/><rect x="20" y="34" width="26" height="30" rx="5" fill="#2d3f52" stroke="#67d7ff" stroke-width="2"/><rect x="37" y="26" width="26" height="30" rx="5" fill="#334a60" stroke="#67d7ff" stroke-width="2"/><rect x="54" y="36" width="24" height="28" rx="5" fill="url(#box)" stroke="#ffe0a3" stroke-width="2"/><path d="M54 46h24" stroke="#7a4a10" stroke-width="2"/><path d="M66 36v28" stroke="#7a4a10" stroke-width="2"/></svg>`);
const ART_MOD = "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f2f4a"/><stop offset="1" stop-color="#070c14"/></linearGradient></defs><rect width="96" height="96" rx="20" fill="url(#bg)"/><g transform="translate(48 48)"><path d="M0-26l8 7 10-3 3 10 9 5-4 10 6 9-8 6-1 11-11-2-8 7-8-7-11 2-1-11-8-6 6-9-4-10 9-5 3-10 10 3z" fill="#67d7ff" opacity="0.18"/><path d="M-10-8h20v6H-10zM-10 2h20v6H-10zM-10 12h13v6H-10z" fill="#9fe6ff"/><circle cx="15" cy="-12" r="5" fill="#7ef0c4"/><circle cx="15" cy="6" r="5" fill="#ffd166"/></g></svg>`);
const ART_CUSTOM = "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f2440"/><stop offset="1" stop-color="#0d0914"/></linearGradient><linearGradient id="star" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a3"/><stop offset="1" stop-color="#ffb703"/></linearGradient></defs><rect width="96" height="96" rx="20" fill="url(#bg)"/><path d="M48 16l9 18 20 3-14 14 3 20-18-10-18 10 3-20-14-14 20-3z" fill="url(#star)" stroke="#fff3c4" stroke-width="2"/><circle cx="70" cy="26" r="3" fill="#7ef0c4"/><circle cx="25" cy="70" r="2.5" fill="#67d7ff"/></svg>`);

export const achievementArt: Record<string, string> = {
    rocket: ART_ROCKET,
    gamepad: ART_GAMEPAD,
    hours: ART_HOURS,
    collection: ART_COLLECTION,
    mod: ART_MOD,
    custom: ART_CUSTOM,
};

export interface Achievement {
    id: string;
    title: string;
    description: string;
    icon: string;
    art: string;
    metric: "manual" | "launches" | "hours" | "instances";
    target: number;
    hidden?: boolean;
    custom?: boolean;
}

export interface AchievementState {
    unlocked: Record<string, number>;
    custom: Achievement[];
}

export interface AchievementContext {
    launches: number;
    hours: number;
    instances: number;
}

const STORAGE_KEY = "mc_achievements_state";
const LOG_KEY = "mc_admin_actions_log";

export const defaultAchievements: Achievement[] = [
    { id: "first-launch", title: "Первый запуск", description: "Запустите игру первый раз.", icon: "rocket", art: ART_ROCKET, metric: "launches", target: 1 },
    { id: "ten-launches", title: "В деле", description: "Запустите игру 10 раз.", icon: "gamepad", art: ART_GAMEPAD, metric: "launches", target: 10 },
    { id: "hundred-hours", title: "Сотка", description: "Проведите в игре 100 часов.", icon: "hours", art: ART_HOURS, metric: "hours", target: 100 },
    { id: "ten-instances", title: "Коллекционер", description: "Создайте 10 сборок.", icon: "collection", art: ART_COLLECTION, metric: "instances", target: 10 },
    { id: "first-mod", title: "Мододел", description: "Добавьте первый мод в сборку.", icon: "mod", art: ART_MOD, metric: "manual", target: 1 },
];

export function loadAchievementState(): AchievementState {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { unlocked: {}, custom: [] };
        const parsed = JSON.parse(raw);
        return {
            unlocked: parsed.unlocked && typeof parsed.unlocked === "object" ? parsed.unlocked : {},
            custom: Array.isArray(parsed.custom) ? parsed.custom : [],
        };
    } catch {
        return { unlocked: {}, custom: [] };
    }
}

export function saveAchievementState(state: AchievementState) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

export function getAllAchievements(state: AchievementState): Achievement[] {
    return [...defaultAchievements, ...secretAchievements, ...state.custom];
}

export function evaluateAchievements(state: AchievementState, context: AchievementContext): { state: AchievementState; unlocked: Achievement[] } {
    const unlocked: Achievement[] = [];
    const nextUnlocked = { ...state.unlocked };
    for (const achievement of getAllAchievements(state)) {
        if (nextUnlocked[achievement.id]) continue;
        let value = 0;
        if (achievement.metric === "launches") value = context.launches;
        else if (achievement.metric === "hours") value = context.hours;
        else if (achievement.metric === "instances") value = context.instances;
        else value = 0;
        if (achievement.metric !== "manual" && value >= achievement.target) {
            nextUnlocked[achievement.id] = Date.now();
            unlocked.push(achievement);
        }
    }
    return { state: { ...state, unlocked: nextUnlocked }, unlocked };
}

export function grantAchievement(state: AchievementState, id: string): AchievementState {
    if (state.unlocked[id]) return state;
    return { ...state, unlocked: { ...state.unlocked, [id]: Date.now() } };
}

export function revokeAchievement(state: AchievementState, id: string): AchievementState {
    const next = { ...state.unlocked };
    delete next[id];
    return { ...state, unlocked: next };
}

export function createCustomAchievement(state: AchievementState, input: { title: string; description: string; icon: string; target: number }): AchievementState {
    const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const achievement: Achievement = {
        id,
        title: input.title.trim() || "Своё достижение",
        description: input.description.trim() || "Создано администратором.",
        icon: "custom",
        art: ART_CUSTOM,
        metric: "manual",
        target: Math.max(1, input.target || 1),
        custom: true,
    };
    return { ...state, custom: [...state.custom, achievement] };
}

export function deleteCustomAchievement(state: AchievementState, id: string): AchievementState {
    const next = { ...state.unlocked };
    delete next[id];
    return { ...state, custom: state.custom.filter(item => item.id !== id), unlocked: next };
}

export function logAdminAction(action: string) {
    try {
        const raw = localStorage.getItem(LOG_KEY);
        const list = raw ? JSON.parse(raw) : [];
        const next = [{ time: Date.now(), action }, ...(Array.isArray(list) ? list : [])].slice(0, 200);
        localStorage.setItem(LOG_KEY, JSON.stringify(next));
    } catch {}
}

export function loadAdminActions(): { time: number; action: string }[] {
    try {
        const raw = localStorage.getItem(LOG_KEY);
        const list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) ? list : [];
    } catch { return []; }
}


const ART_SECRET = "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1a0f2e"/><stop offset="1" stop-color="#05030a"/></linearGradient><linearGradient id="orb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e879f9"/><stop offset="0.5" stop-color="#818cf8"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs><rect width="96" height="96" rx="20" fill="url(#bg)"/><circle cx="48" cy="48" r="24" fill="url(#orb)" opacity="0.9"/><circle cx="48" cy="48" r="24" fill="none" stroke="#f0abfc" stroke-width="2"/><ellipse cx="48" cy="48" rx="34" ry="10" fill="none" stroke="#a5f3fc" stroke-width="2" opacity="0.8" transform="rotate(-20 48 48)"/><circle cx="30" cy="34" r="3" fill="#ffffff"/><circle cx="68" cy="28" r="2" fill="#a5f3fc"/><circle cx="72" cy="66" r="2.5" fill="#f0abfc"/></svg>`);

export const secretAchievements: Achievement[] = [
    { id: "secret-konami", title: "↑↑↓↓←→←→BA", description: "Введите код Konami на главном экране.", icon: "secret", art: ART_SECRET, metric: "manual", target: 1, hidden: true },
    { id: "secret-night", title: "Полуночник", description: "Запустите игру между 2 и 5 часами ночи.", icon: "secret", art: ART_SECRET, metric: "manual", target: 1, hidden: true },
    { id: "secret-all-themes", title: "Коллекционер тем", description: "Примените все секретные темы лаунчера.", icon: "secret", art: ART_SECRET, metric: "manual", target: 1, hidden: true },
];

export function getSecretAchievements(): Achievement[] {
    return secretAchievements;
}
