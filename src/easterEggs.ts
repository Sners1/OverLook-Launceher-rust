export type Season = "newyear" | "halloween" | "april" | "summer" | "none";

export function getSeason(date = new Date()): Season {
    const month = date.getMonth() + 1;
    const day = date.getDate();
    if (month === 12 || (month === 1 && day <= 10)) return "newyear";
    if (month === 10 && day >= 24) return "halloween";
    if (month === 4 && day === 1) return "april";
    if (month === 6 || month === 7 || (month === 8 && day <= 20)) return "summer";
    return "none";
}

export function getSeasonalTheme(season: Season): string | null {
    if (season === "newyear") return "ny";
    if (season === "halloween") return "halloween";
    return null;
}

export function getSeasonalBanner(season: Season): { title: string; text: string; icon: string } | null {
    if (season === "newyear") return { title: "С Новым годом!", text: "Включена новогодняя тема и снег. Отключить можно в настройках.", icon: "🎄" };
    if (season === "halloween") return { title: "Хэллоуин в OverLook", text: "Тыквы, летучие мыши и атмосферный фон уже включены.", icon: "🎃" };
    if (season === "april") return { title: "1 апреля", text: "В лаунчере спрятаны шуточные версии Minecraft. Загляните в фильтры.", icon: "🤡" };
    if (season === "summer") return { title: "Летний режим", text: "Попробуйте живые обои «Океан» в настройках лаунчера.", icon: "🌊" };
    return null;
}

export const SECRET_THEMES = ["matrix", "vaporwave", "terminal"] as const;

export const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];

export function isKonami(sequence: string[]): boolean {
    if (sequence.length < KONAMI.length) return false;
    const tail = sequence.slice(-KONAMI.length).map(item => item.length === 1 ? item.toLowerCase() : item);
    return KONAMI.every((key, index) => key.toLowerCase() === tail[index].toLowerCase());
}

export function isNightTime(date = new Date()): boolean {
    const hour = date.getHours();
    return hour >= 2 && hour < 5;
}

export function isWeekend(date = new Date()): boolean {
    const day = date.getDay();
    return day === 0 || day === 6;
}
