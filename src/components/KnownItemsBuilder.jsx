import { useMemo, useState } from "react";
import { Box, Check, Plus, Search, Trash2, X } from "lucide-react";
import { ALL_ITEMS, QUALITIES, QUALITY_RANK, formatCoin } from "../data/items.js";
import ItemIcon from "./ItemIcon.jsx";
import QualitySelector from "./QualitySelector.jsx";

function formatCompactCoin(value) {
    if (value >= 1_000_000) {
        const m = value / 1_000_000;
        return `${
            Number.isInteger(m)
                ? m
                : m
                      .toFixed(2)
                      .replace(/\.?0+$/, "")
                      .replace(".", ",")
        }M`;
    }
    if (value >= 1_000) {
        const k = value / 1_000;
        return `${Number.isInteger(k) ? k : k.toFixed(1).replace(/\.0$/, "").replace(".", ",")}k`;
    }
    return String(value);
}

function getAreaFromSilhouette(sil) {
    if (!sil) return null;
    const [w, h] = String(sil).split("x").map(Number);
    return Number.isFinite(w) && Number.isFinite(h) ? w * h : null;
}

function resolveDisplayVisual(entry) {
    if (entry.icon) {
        return { icon: entry.icon, fallbackLabel: "" };
    }

    const matches = ALL_ITEMS.filter((v) => {
        if (entry.quality && v.quality !== entry.quality) return false;
        if (entry.category && v.category !== entry.category) return false;
        if (entry.silhouette && v.silhouette !== entry.silhouette) return false;
        if (entry.mode === "exact" && entry.value !== null && v.value !== entry.value) {
            return false;
        }
        return true;
    });

    const uniqueIcons = [...new Set(matches.map((m) => m.icon).filter(Boolean))];
    if (uniqueIcons.length === 1) {
        return { icon: uniqueIcons[0], fallbackLabel: "" };
    }

    return {
        icon: "",
        fallbackLabel: entry.silhouette ? entry.silhouette.replace("x", "×") : "?",
    };
}

export default function KnownItemsBuilder({
    knownItems,
    onAddKnownItem,
    onRemoveKnownItem,
    onClearKnownItems,
}) {
    const [entryMode, setEntryMode] = useState("visual"); // "visual" | "partial"

    // Visual picker states
    const [search, setSearch] = useState("");
    const [filterQuality, setFilterQuality] = useState("ALL");
    const [filterCategory, setFilterCategory] = useState("ALL");
    const [filterSilhouette, setFilterSilhouette] = useState("ALL");
    const [selectedCatalogIdx, setSelectedCatalogIdx] = useState(0);
    const [visualCount, setVisualCount] = useState(1);

    // Partial attribute states
    const [partialQuality, setPartialQuality] = useState("");
    const [partialCategory, setPartialCategory] = useState("");
    const [partialSilhouette, setPartialSilhouette] = useState("");
    const [partialValue, setPartialValue] = useState("");
    const [partialCount, setPartialCount] = useState(1);

    const categories = useMemo(() => [...new Set(ALL_ITEMS.map((item) => item.category))], []);

    const silhouettes = useMemo(() => {
        const unique = [...new Set(ALL_ITEMS.map((item) => item.silhouette).filter(Boolean))];
        return unique.sort((a, b) => {
            const [aw, ah] = a.split("x").map(Number);
            const [bw, bh] = b.split("x").map(Number);
            return aw - bw || ah - bh;
        });
    }, []);

    const sortedCatalog = useMemo(() => {
        return [...ALL_ITEMS].sort(
            (a, b) =>
                (QUALITY_RANK[b.quality] || 0) - (QUALITY_RANK[a.quality] || 0) ||
                b.value - a.value,
        );
    }, []);

    const filteredCatalog = useMemo(() => {
        const q = search.trim().toLowerCase();
        return sortedCatalog.filter((item) => {
            if (filterQuality !== "ALL" && item.quality !== filterQuality) return false;
            if (filterCategory !== "ALL" && item.category !== filterCategory) return false;
            if (filterSilhouette !== "ALL" && item.silhouette !== filterSilhouette) return false;
            if (!q) return true;
            return (
                item.category.toLowerCase().includes(q) ||
                item.silhouette.toLowerCase().includes(q) ||
                String(item.value).includes(q) ||
                formatCoin(item.value).toLowerCase().includes(q)
            );
        });
    }, [sortedCatalog, search, filterQuality, filterCategory, filterSilhouette]);

    const activeSelectedItem =
        filteredCatalog[Math.min(selectedCatalogIdx, Math.max(0, filteredCatalog.length - 1))] ||
        null;

    const handleAddVisual = (e) => {
        e.preventDefault();
        if (!activeSelectedItem) return;
        const count = Math.max(1, Math.min(120, Math.floor(Number(visualCount) || 1)));

        onAddKnownItem({
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            mode: "exact",
            quality: activeSelectedItem.quality,
            category: activeSelectedItem.category,
            silhouette: activeSelectedItem.silhouette,
            value: activeSelectedItem.value,
            icon: activeSelectedItem.icon || "",
            count,
        });
        setVisualCount(1);
    };

    const canAddPartial = Boolean(
        partialQuality || partialCategory || partialSilhouette || partialValue !== "",
    );

    const handleAddPartial = (e) => {
        e.preventDefault();
        if (!canAddPartial) return;
        const parsedVal = partialValue !== "" ? Number(partialValue) : null;
        const isExact = parsedVal !== null && Number.isFinite(parsedVal) && parsedVal >= 0;
        const count = Math.max(1, Math.min(120, Math.floor(Number(partialCount) || 1)));

        const candidateMatches = ALL_ITEMS.filter((v) => {
            if (partialQuality && v.quality !== partialQuality) return false;
            if (partialCategory && v.category !== partialCategory) return false;
            if (partialSilhouette && v.silhouette !== partialSilhouette) return false;
            if (isExact && v.value !== parsedVal) return false;
            return true;
        });
        const uniqueIcons = [...new Set(candidateMatches.map((m) => m.icon).filter(Boolean))];

        onAddKnownItem({
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            mode: isExact ? "exact" : "partial",
            quality: partialQuality || null,
            category: partialCategory || null,
            silhouette: partialSilhouette || null,
            value: isExact ? parsedVal : null,
            icon: uniqueIcons.length === 1 ? uniqueIcons[0] : "",
            count,
        });

        setPartialValue("");
        setPartialCount(1);
    };

    const totalKnownCount = knownItems.reduce(
        (acc, it) => acc + Math.max(0, Math.floor(Number(it.count) || 0)),
        0,
    );

    return (
        <div className="bg-panel border border-line rounded-[14px] p-4.5 mt-4">
            <div className="flex items-center justify-between gap-2.5 mb-3 flex-wrap">
                <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-ink-primary m-0">
                    <Box size={16} className="text-volt" />
                    Vật phẩm trong hòm
                    {totalKnownCount > 0 && (
                        <span className="font-mono tabular-nums text-xs font-semibold px-2 py-0.5 rounded-full bg-volt-dim text-volt border border-volt-border">
                            {totalKnownCount} món
                        </span>
                    )}
                </h2>

                <div className="flex items-center gap-1 bg-page p-0.5 rounded-lg border border-line">
                    <button
                        type="button"
                        onClick={() => setEntryMode("visual")}
                        className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold cursor-pointer transition-colors ${
                            entryMode === "visual"
                                ? "bg-volt text-page"
                                : "text-ink-secondary hover:text-ink-primary"
                        }`}>
                        Đã biết
                    </button>
                    <button
                        type="button"
                        onClick={() => setEntryMode("partial")}
                        className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold cursor-pointer transition-colors ${
                            entryMode === "partial"
                                ? "bg-volt text-page"
                                : "text-ink-secondary hover:text-ink-primary"
                        }`}>
                        Theo gợi ý
                    </button>
                </div>
            </div>

            {entryMode === "visual" ? (
                <form onSubmit={handleAddVisual} className="space-y-2.5">
                    <QualitySelector
                        compact
                        includeAll
                        value={filterQuality}
                        onChange={(q) => {
                            setFilterQuality(q);
                            setSelectedCatalogIdx(0);
                        }}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_152px] gap-2">
                        <select
                            value={filterCategory}
                            onChange={(e) => {
                                setFilterCategory(e.target.value);
                                setSelectedCatalogIdx(0);
                            }}
                            aria-label="Lọc phân loại vật phẩm đã biết"
                            className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-2.5 py-1.75 text-[12.5px] outline-none focus:border-volt">
                            <option value="ALL">Tất cả phân loại</option>
                            {categories.map((cat) => (
                                <option key={cat} value={cat}>
                                    {cat}
                                </option>
                            ))}
                        </select>

                        <select
                            value={filterSilhouette}
                            onChange={(e) => {
                                setFilterSilhouette(e.target.value);
                                setSelectedCatalogIdx(0);
                            }}
                            aria-label="Lọc kích thước vật phẩm đã biết"
                            className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-2.5 py-1.75 text-[12.5px] outline-none focus:border-volt">
                            <option value="ALL">Mọi kích thước</option>
                            {silhouettes.map((sil) => (
                                <option key={sil} value={sil}>
                                    {sil.replace("x", "×")}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="relative">
                        <Search
                            size={14}
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
                        />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setSelectedCatalogIdx(0);
                            }}
                            placeholder="Tìm nhanh theo giá hoặc kích thước..."
                            className="w-full bg-card text-ink-primary border border-line rounded-[9px] pl-8 pr-7 py-1.75 text-[12.5px] outline-none focus:border-volt"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch("")}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary cursor-pointer">
                                <X size={13} />
                            </button>
                        )}
                    </div>

                    {filteredCatalog.length === 0 ? (
                        <div className="bg-page/60 border border-line rounded-[10px] py-5 px-3 text-center text-xs text-ink-muted">
                            Không có vật phẩm nào khớp bộ lọc.
                        </div>
                    ) : (
                        <div className="max-h-56 overflow-y-auto pr-1 grid grid-cols-4 sm:grid-cols-5 gap-2 bg-page/55 border border-line rounded-[11px] p-2">
                            {filteredCatalog.map((item, idx) => {
                                const isSelected =
                                    activeSelectedItem && item === activeSelectedItem;
                                return (
                                    <button
                                        key={`${item.quality}-${item.category}-${item.silhouette}-${item.value}-${idx}`}
                                        type="button"
                                        onClick={() => setSelectedCatalogIdx(idx)}
                                        className={`group relative flex flex-col items-center p-1 rounded-xl border transition-all cursor-pointer ${
                                            isSelected
                                                ? "bg-volt/12 border-volt ring-1 ring-volt"
                                                : "bg-card/65 border-line hover:border-line-strong"
                                        }`}
                                        title={`${item.category} • ${item.silhouette.replace("x", "×")} • ${formatCoin(item.value)} Xu`}>
                                        <div className="relative">
                                            <ItemIcon
                                                icon={item.icon}
                                                quality={item.quality}
                                                size="sm"
                                            />
                                            <span className="absolute top-0.5 left-0.5 px-1 rounded bg-black/75 font-mono text-[9.5px] font-semibold text-white/90 leading-tight">
                                                {item.silhouette.replace("x", "×")}
                                            </span>
                                            {isSelected && (
                                                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-volt text-page flex items-center justify-center">
                                                    <Check size={10} strokeWidth={3} />
                                                </span>
                                            )}
                                        </div>
                                        <span className="mt-1 font-mono tabular-nums text-[10.5px] font-semibold text-ink-primary truncate max-w-full">
                                            {formatCompactCoin(item.value)}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {activeSelectedItem && (
                        <div className="flex items-center justify-between gap-2.5 bg-card border border-line rounded-[10px] p-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <ItemIcon
                                    icon={activeSelectedItem.icon}
                                    quality={activeSelectedItem.quality}
                                    size="sm"
                                />
                                <div className="min-w-0">
                                    <div className="font-mono tabular-nums text-[13px] font-bold text-ink-primary truncate">
                                        {formatCoin(activeSelectedItem.value)} Xu
                                    </div>
                                    <div className="text-[11.5px] text-ink-secondary truncate">
                                        {activeSelectedItem.category} •{" "}
                                        {activeSelectedItem.silhouette.replace("x", "×")}
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                                <input
                                    type="number"
                                    min={1}
                                    max={120}
                                    value={visualCount}
                                    onChange={(e) => setVisualCount(e.target.value)}
                                    aria-label="Số lượng"
                                    className="w-14 bg-page text-ink-primary border border-line rounded-lg px-2 py-1.5 text-center font-mono tabular-nums text-[12.5px] outline-none focus:border-volt"
                                />
                                <button
                                    type="submit"
                                    className="inline-flex items-center gap-1 bg-volt text-page font-semibold rounded-lg px-3 py-1.5 text-[12.5px] cursor-pointer hover:brightness-105 transition">
                                    <Plus size={14} />
                                    Thêm
                                </button>
                            </div>
                        </div>
                    )}
                </form>
            ) : (
                <form onSubmit={handleAddPartial} className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="block text-[11.5px] font-semibold text-ink-secondary mb-1">
                                Phẩm chất
                            </label>
                            <select
                                value={partialQuality}
                                onChange={(e) => setPartialQuality(e.target.value)}
                                className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-2.5 py-2 text-[12.5px] outline-none focus:border-volt">
                                <option value="">Bất kỳ</option>
                                {QUALITIES.map((q) => (
                                    <option key={q} value={q}>
                                        Cấp {q}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-[11.5px] font-semibold text-ink-secondary mb-1">
                                Kích thước
                            </label>
                            <select
                                value={partialSilhouette}
                                onChange={(e) => setPartialSilhouette(e.target.value)}
                                className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-2.5 py-2 text-[12.5px] outline-none focus:border-volt">
                                <option value="">Bất kỳ</option>
                                {silhouettes.map((sil) => (
                                    <option key={sil} value={sil}>
                                        {sil.replace("x", "×")}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="block text-[11.5px] font-semibold text-ink-secondary mb-1">
                            Phân loại
                        </label>
                        <select
                            value={partialCategory}
                            onChange={(e) => setPartialCategory(e.target.value)}
                            className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-2.5 py-2 text-[12.5px] outline-none focus:border-volt">
                            <option value="">Bất kỳ phân loại</option>
                            {categories.map((cat) => (
                                <option key={cat} value={cat}>
                                    {cat}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="grid grid-cols-[1fr_76px_auto] gap-2 items-end">
                        <div>
                            <label className="block text-[11.5px] font-semibold text-ink-secondary mb-1">
                                Giá trị (tùy chọn)
                            </label>
                            <input
                                type="number"
                                min={0}
                                step={50}
                                value={partialValue}
                                onChange={(e) => setPartialValue(e.target.value)}
                                placeholder="Để trống nếu chưa rõ"
                                className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-2.5 py-2 font-mono tabular-nums text-[12.5px] outline-none focus:border-volt"
                            />
                        </div>

                        <div>
                            <label className="block text-[11.5px] font-semibold text-ink-secondary mb-1">
                                Số lượng
                            </label>
                            <input
                                type="number"
                                min={1}
                                max={120}
                                value={partialCount}
                                onChange={(e) => setPartialCount(e.target.value)}
                                className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-2 py-2 text-center font-mono tabular-nums text-[12.5px] outline-none focus:border-volt"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={!canAddPartial}
                            className="inline-flex items-center gap-1 bg-volt text-page font-semibold rounded-[9px] px-3 py-2 text-[12.5px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
                            <Plus size={14} />
                            Thêm
                        </button>
                    </div>
                </form>
            )}

            {knownItems.length > 0 && (
                <div className="mt-3.5 pt-3 border-t border-line space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[11.5px] font-semibold text-ink-muted uppercase tracking-wider">
                            Danh sách đã thêm ({knownItems.length})
                        </span>
                        <button
                            type="button"
                            onClick={onClearKnownItems}
                            className="text-[11.5px] text-ink-muted hover:text-danger cursor-pointer transition-colors">
                            Xóa tất cả
                        </button>
                    </div>

                    <ul className="space-y-1.5 m-0 p-0 list-none">
                        {knownItems.map((entry) => {
                            const visual = resolveDisplayVisual(entry);
                            const area = getAreaFromSilhouette(entry.silhouette);
                            const metaParts = [
                                entry.category || "Bất kỳ phân loại",
                                entry.silhouette ? entry.silhouette.replace("x", "×") : null,
                                area ? `${area} ô` : null,
                            ].filter(Boolean);

                            return (
                                <li
                                    key={entry.id}
                                    className="flex items-center justify-between gap-2.5 bg-page/70 border border-line rounded-[10px] p-2">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <ItemIcon
                                            icon={visual.icon}
                                            quality={entry.quality}
                                            size="sm"
                                            fallbackLabel={visual.fallbackLabel}
                                        />

                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <span className="font-mono tabular-nums text-[13px] font-bold text-ink-primary truncate">
                                                    {entry.mode === "exact" && entry.value !== null
                                                        ? `${formatCoin(entry.value)} Xu`
                                                        : entry.quality
                                                          ? `Vật phẩm cấp ${entry.quality}`
                                                          : "Vật phẩm chưa rõ giá"}
                                                </span>
                                                <span className="shrink-0 font-mono tabular-nums text-[11px] font-bold px-1.5 py-px rounded bg-white/8 text-volt">
                                                    ×{entry.count}
                                                </span>
                                            </div>

                                            <div className="text-[11.5px] text-ink-secondary truncate mt-0.5">
                                                {metaParts.join(" • ")}
                                            </div>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => onRemoveKnownItem(entry.id)}
                                        aria-label="Xóa vật phẩm"
                                        className="p-1.5 rounded-lg text-ink-muted hover:text-danger hover:bg-danger-bg cursor-pointer transition-colors shrink-0">
                                        <Trash2 size={14} />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
        </div>
    );
}
