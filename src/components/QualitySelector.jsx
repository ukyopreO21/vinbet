import { QUALITIES } from "../data/items.js";
import { QUALITY_VAR_MAP } from "./ItemIcon.jsx";

export default function QualitySelector({
    value,
    onChange,
    includeAll = false,
    allValue = "ALL",
    allLabel = "Tất cả",
    compact = false,
}) {
    const padClass = compact
        ? "px-2 py-1 rounded-md text-[11.5px]"
        : "px-3 py-1.5 rounded-lg text-xs";
    const dotClass = compact ? "w-2 h-2" : "w-2.5 h-2.5";

    return (
        <div className={`flex flex-wrap items-center ${compact ? "gap-1" : "gap-1.5"}`}>
            {includeAll && (
                <button
                    type="button"
                    onClick={() => onChange(allValue)}
                    className={`${padClass} font-semibold border cursor-pointer transition-colors ${
                        value === allValue
                            ? "bg-volt text-page border-volt"
                            : "bg-card text-ink-secondary border-line hover:text-ink-primary"
                    }`}>
                    {allLabel}
                </button>
            )}

            {QUALITIES.map((q) => {
                const active = value === q;
                return (
                    <button
                        key={q}
                        type="button"
                        onClick={() => onChange(q)}
                        className={`inline-flex items-center ${compact ? "gap-1" : "gap-1.5"} ${padClass} font-semibold border cursor-pointer transition-colors ${
                            active
                                ? "bg-white/12 text-ink-primary border-line-strong"
                                : "bg-card text-ink-secondary border-line hover:text-ink-primary"
                        }`}>
                        <span
                            className={`${dotClass} rounded-full`}
                            style={{ backgroundColor: QUALITY_VAR_MAP[q] }}
                        />
                        {q}
                    </button>
                );
            })}
        </div>
    );
}
