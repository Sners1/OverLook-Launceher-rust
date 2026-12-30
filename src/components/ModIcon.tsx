import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_ICON } from "../utils";

const cache = new Map<string, string>();

export function ModIcon({ instanceId, filename, size = 34 }: { instanceId: string; filename: string; size?: number }) {
    const cleanName = filename.replace(/\.disabled$/, "");
    const cacheKey = `${instanceId}:${cleanName}`;
    const [src, setSrc] = useState<string | null>(cache.get(cacheKey) || null);

    useEffect(() => {
        if (!instanceId || !cleanName.toLowerCase().endsWith(".jar")) return;
        if (cache.has(cacheKey)) {
            setSrc(cache.get(cacheKey) || null);
            return;
        }
        let cancelled = false;
        invoke<string | null>("get_mod_icon", { instanceId, filename: cleanName })
            .then((data) => {
                if (cancelled) return;
                if (data) cache.set(cacheKey, data);
                setSrc(data || null);
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [instanceId, cleanName]);

    return (
        <img
            src={src || DEFAULT_ICON}
            alt=""
            className="mod-file-icon"
            style={{ width: size, height: size }}
            onError={(e) => { e.currentTarget.src = DEFAULT_ICON; }}
        />
    );
}
