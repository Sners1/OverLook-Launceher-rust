import { isTestVariant } from "../test/variant";
import { TestLoaderIcon } from "../test/LoaderIcons";

interface Props {
    loader: string;
    size?: number;
}

export function normalizeLoader(loader: string): "Vanilla" | "Forge" | "Fabric" | "NeoForge" {
    const value = loader.toLowerCase();
    if (value.includes("neoforge")) return "NeoForge";
    if (value.includes("forge")) return "Forge";
    if (value.includes("fabric")) return "Fabric";
    return "Vanilla";
}

export function loaderFromVersion(version: string): "Vanilla" | "Forge" | "Fabric" | "NeoForge" {
    if (version.includes("-neoforge")) return "NeoForge";
    if (version.includes("-forge")) return "Forge";
    if (version.includes("-fabric")) return "Fabric";
    return "Vanilla";
}

export function LoaderIcon({ loader, size = 18 }: Props) {
    if (isTestVariant) return <TestLoaderIcon loader={loader} size={size} />;
    const kind = normalizeLoader(loader);
    if (kind === "Forge") {
        return (
            <svg className="loader-icon loader-icon-forge" width={size} height={size} viewBox="0 0 24 24" aria-label="Forge">
                <path d="M5 6h14l-1.4 4H6.4L5 6z" fill="#8a949e" />
                <path d="M7 10h10v3H7z" fill="#5f6b76" />
                <path d="M4 13h16l-1 5H5l-1-5z" fill="#3f4a54" />
                <path d="M9 5h6v1.4H9z" fill="#c5d0da" />
            </svg>
        );
    }
    if (kind === "NeoForge") {
        return (
            <svg className="loader-icon loader-icon-neoforge" width={size} height={size} viewBox="0 0 24 24" aria-label="NeoForge">
                <path d="M5 6h14l-1.4 4H6.4L5 6z" fill="#59c3ff" />
                <path d="M7 10h10v3H7z" fill="#2585b8" />
                <path d="M4 13h16l-1 5H5l-1-5z" fill="#164e69" />
                <circle cx="18.5" cy="5.5" r="2.8" fill="#8bf0d1" />
                <path d="M18.5 3.4v1.2M18.5 6.4v1.2M16.4 5.5h1.2M19.4 5.5h1.2" stroke="#164e69" strokeWidth="1" />
            </svg>
        );
    }
    if (kind === "Fabric") {
        return (
            <svg className="loader-icon loader-icon-fabric" width={size} height={size} viewBox="0 0 24 24" aria-label="Fabric">
                <path d="M4 7c3-3 5 3 8 0s5 3 8 0v6c-3 3-5-3-8 0s-5-3-8 0V7z" fill="#d9b47a" />
                <path d="M4 13c3-3 5 3 8 0s5 3 8 0v4c-3 3-5-3-8 0s-5-3-8 0v-4z" fill="#b98b52" />
                <path d="M7 7v9M12 7v9M17 7v9" stroke="#f4e2c1" strokeWidth="0.8" opacity="0.8" />
            </svg>
        );
    }
    return (
        <svg className="loader-icon loader-icon-vanilla" width={size} height={size} viewBox="0 0 24 24" aria-label="Vanilla">
            <path d="M4 8l8-4 8 4-8 4-8-4z" fill="#6fce4d" />
            <path d="M4 8v8l8 4v-8L4 8z" fill="#8b5c3a" />
            <path d="M12 12v8l8-4V8l-8 4z" fill="#6f4529" />
            <path d="M6 10v2M9 11v2M14 13v2M17 12v2" stroke="#4f8f39" strokeWidth="1" />
        </svg>
    );
}
