import { useState } from "react";
import { Package } from "lucide-react";

export const QUALITY_VAR_MAP = {
    Z: "var(--color-q-z)",
    S: "var(--color-q-s)",
    A: "var(--color-q-a)",
    B: "var(--color-q-b)",
    C: "var(--color-q-c)",
};

export function getQualitySolidGradient(quality) {
    const baseColor = QUALITY_VAR_MAP[quality];
    if (!baseColor) return undefined;
    return {
        background: `linear-gradient(180deg, color-mix(in srgb, ${baseColor} 62%, #0d0f14) 0%, color-mix(in srgb, ${baseColor} 88%, #0d0f14) 12%, ${baseColor} 24%, ${baseColor} 100%)`,
        borderColor: `color-mix(in srgb, ${baseColor} 78%, #000000)`,
    };
}

const SIZE_CLASSES = {
    sm: { box: "w-12 h-12 rounded-[10px] p-1", icon: 18, text: "text-[11px]" },
    md: { box: "w-14 h-14 rounded-[11px] p-1", icon: 20, text: "text-xs" },
    lg: { box: "w-20 h-20 rounded-xl p-1", icon: 26, text: "text-sm" },
};

export default function ItemIcon({ icon, quality, size = "md", fallbackLabel = "" }) {
    const [failed, setFailed] = useState(false);
    const dims = SIZE_CLASSES[size] || SIZE_CLASSES.md;
    const src = icon ? `${import.meta.env.BASE_URL}images/${icon}` : "";

    return (
        <div
            style={getQualitySolidGradient(quality)}
            className={`${dims.box} shrink-0 border bg-card flex items-center justify-center overflow-hidden`}
            title={quality ? `Phẩm chất ${quality}` : "Chưa xác định phẩm chất"}>
            {src && !failed ? (
                <img
                    src={src}
                    alt=""
                    loading="lazy"
                    onError={() => setFailed(true)}
                    className="w-full h-full object-contain select-none"
                />
            ) : fallbackLabel ? (
                <span className={`font-mono font-bold text-white/90 ${dims.text}`}>
                    {fallbackLabel}
                </span>
            ) : (
                <Package size={dims.icon} className="text-white/85" />
            )}
        </div>
    );
}
