import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import ItemIcon from "./ItemIcon.jsx";
import QualitySelector from "./QualitySelector.jsx";
import { ALL_ITEMS, QUALITY_RANK, formatCoin } from "../data/items.js";

function parseDimensions(item) {
    if (Number.isFinite(item.width) && Number.isFinite(item.height)) {
        return { w: item.width, h: item.height };
    }
    const [wStr, hStr] = String(item.silhouette || "1x1").split("x");
    const w = Math.max(1, Math.min(4, Number(wStr) || 1));
    const h = Math.max(1, Math.min(4, Number(hStr) || 1));
    return { w, h };
}

function SilhouetteGrid4x4({ width, height }) {
    return (
        <div
            className="grid grid-cols-4 grid-rows-4 gap-0.75 p-1.5 rounded-lg bg-page/75 border border-line shrink-0"
            aria-label={`Kích thước ${width}x${height}`}>
            {Array.from({ length: 16 }, (_, idx) => {
                const row = Math.floor(idx / 4);
                const col = idx % 4;
                const active = col < width && row < height;
                return (
                    <span
                        key={idx}
                        className={`w-2.5 h-2.5 rounded-xs border transition-colors ${
                            active ? "bg-volt/85 border-volt" : "bg-white/3 border-white/8"
                        }`}
                    />
                );
            })}
        </div>
    );
}

export default function ItemCatalog() {
    const [search, setSearch] = useState("");
    const [selectedQuality, setSelectedQuality] = useState("ALL");
    const [selectedCategory, setSelectedCategory] = useState("ALL");
    const [selectedSilhouette, setSelectedSilhouette] = useState("ALL");
    const [sortBy, setSortBy] = useState("value-desc");

    const categories = useMemo(() => [...new Set(ALL_ITEMS.map((item) => item.category))], []);

    const silhouettes = useMemo(() => {
        const unique = [...new Set(ALL_ITEMS.map((item) => item.silhouette).filter(Boolean))];
        return unique.sort((a, b) => {
            const [aw, ah] = a.split("x").map(Number);
            const [bw, bh] = b.split("x").map(Number);
            return aw - bw || ah - bh;
        });
    }, []);

    const filteredItems = useMemo(() => {
        const q = search.trim().toLowerCase();
        const list = ALL_ITEMS.filter((item) => {
            if (selectedQuality !== "ALL" && item.quality !== selectedQuality) {
                return false;
            }
            if (selectedCategory !== "ALL" && item.category !== selectedCategory) {
                return false;
            }
            if (selectedSilhouette !== "ALL" && item.silhouette !== selectedSilhouette) {
                return false;
            }
            if (!q) return true;

            const valuePlain = String(item.value);
            const valueFormatted = formatCoin(item.value).toLowerCase();
            return (
                item.category.toLowerCase().includes(q) ||
                item.silhouette.toLowerCase().includes(q) ||
                valuePlain.includes(q) ||
                valueFormatted.includes(q) ||
                String(item.icon || "")
                    .toLowerCase()
                    .includes(q)
            );
        });

        return [...list].sort((a, b) => {
            const dimA = parseDimensions(a);
            const dimB = parseDimensions(b);
            const areaA = a.area ?? dimA.w * dimA.h;
            const areaB = b.area ?? dimB.w * dimB.h;

            switch (sortBy) {
                case "value-asc":
                    return a.value - b.value || areaA - areaB;
                case "quality-desc":
                    return (
                        (QUALITY_RANK[b.quality] || 0) - (QUALITY_RANK[a.quality] || 0) ||
                        b.value - a.value
                    );
                case "value-desc":
                default:
                    return b.value - a.value || areaA - areaB;
            }
        });
    }, [search, selectedQuality, selectedCategory, selectedSilhouette, sortBy]);

    return (
        <section className="space-y-4">
            <div className="bg-panel border border-line rounded-[14px] p-4.5 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_205px_165px_185px] gap-2.5">
                    <div className="relative">
                        <Search
                            size={15}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
                        />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Tìm theo giá tiền, phân loại..."
                            className="w-full bg-card text-ink-primary border border-line rounded-[9px] pl-9 pr-8 py-2.25 text-[13.5px] outline-none transition-[border-color,box-shadow] duration-150 focus:border-volt focus:shadow-[0_0_0_2px_var(--color-volt-dim)]"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch("")}
                                aria-label="Xóa tìm kiếm"
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary cursor-pointer">
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        aria-label="Lọc theo phân loại"
                        className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-3 py-2.25 text-[13.5px] outline-none focus:border-volt">
                        <option value="ALL">Tất cả phân loại</option>
                        {categories.map((cat) => (
                            <option key={cat} value={cat}>
                                {cat}
                            </option>
                        ))}
                    </select>

                    <select
                        value={selectedSilhouette}
                        onChange={(e) => setSelectedSilhouette(e.target.value)}
                        aria-label="Lọc theo kích thước"
                        className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-3 py-2.25 text-[13.5px] outline-none focus:border-volt">
                        <option value="ALL">Tất cả kích thước</option>
                        {silhouettes.map((sil) => (
                            <option key={sil} value={sil}>
                                {sil.replace("x", "×")}
                            </option>
                        ))}
                    </select>

                    <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        aria-label="Sắp xếp vật phẩm"
                        className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-3 py-2.25 text-[13.5px] outline-none focus:border-volt">
                        <option value="value-desc">Giá trị: Cao → Thấp</option>
                        <option value="value-asc">Giá trị: Thấp → Cao</option>
                        <option value="quality-desc">Phẩm chất: Z → C</option>
                    </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                    <QualitySelector
                        includeAll
                        value={selectedQuality}
                        onChange={setSelectedQuality}
                    />

                    <span className="text-xs text-ink-muted font-mono tabular-nums">
                        Hiển thị {filteredItems.length} / {ALL_ITEMS.length} vật phẩm
                    </span>
                </div>
            </div>

            {filteredItems.length === 0 ? (
                <div className="bg-panel border border-line rounded-[14px] p-8 text-center text-sm text-ink-secondary">
                    Không tìm thấy vật phẩm nào khớp với bộ lọc hiện tại.
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {filteredItems.map((item, idx) => {
                        const { w, h } = parseDimensions(item);
                        const area = item.area ?? w * h;

                        return (
                            <article
                                key={
                                    item.id ??
                                    `${item.category}-${item.quality}-${item.silhouette}-${item.value}-${idx}`
                                }
                                className="bg-panel border border-line hover:border-line-strong rounded-[13px] p-3 flex items-start justify-between gap-2.5 transition-colors">
                                <div className="flex items-center gap-3 min-w-0 my-auto">
                                    <ItemIcon icon={item.icon} quality={item.quality} />

                                    <div className="min-w-0 flex flex-col justify-center">
                                        <div className="font-mono tabular-nums text-[15px] font-bold leading-tight text-ink-primary truncate">
                                            {formatCoin(item.value)}{" "}
                                            <span className="text-[11.5px] font-semibold text-ink-secondary">
                                                Xu
                                            </span>
                                        </div>

                                        <div className="text-[12px] leading-tight text-ink-secondary truncate mt-1">
                                            {item.category}
                                        </div>

                                        <div className="text-[11.5px] leading-tight text-ink-muted font-mono tabular-nums mt-1">
                                            {area} ô
                                        </div>
                                    </div>
                                </div>

                                <SilhouetteGrid4x4 width={w} height={h} />
                            </article>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
