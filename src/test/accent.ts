const PALETTE = [
    "#10b981", "#34d399", "#22d3ee", "#38bdf8", "#818cf8",
    "#c084fc", "#f472b6", "#fb7185", "#f87171", "#fb923c",
    "#fbbf24", "#a3e635", "#4ade80", "#2dd4bf", "#60a5fa"
];

export function accentFromName(name: string): string {
    let hash = 0;
    const value = name || "instance";
    for (let i = 0; i < value.length; i++) {
        hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
    }
    return PALETTE[hash % PALETTE.length];
}

export function hexToHue(hex: string): number {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let hue = 0;
    if (max !== min) {
        const delta = max - min;
        if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0);
        else if (max === g) hue = (b - r) / delta + 2;
        else hue = (r - g) / delta + 4;
        hue /= 6;
    }
    return Math.round(hue * 360);
}
