import { useMemo, useState } from "react";
import { PackageSearch } from "lucide-react";
import { ALL_ITEMS, AREAS, CATEGORIES, QUALITIES, SILHOUETTES, formatCoin } from "../data/items.js";
import QualityBadge from "./QualityBadge.jsx";

const SELECT_CLASS =
    "w-full bg-card text-ink-primary border border-line rounded-[9px] px-3 py-[9px] text-[13.5px] outline-none transition-[border-color,box-shadow] duration-150 focus:border-volt focus:shadow-[0_0_0_2px_var(--color-volt-dim)]";

export default function ItemCatalog() {
    const [qualityFilter, setQualityFilter] = useState("ALL");
    const [categoryFilter, setCategoryFilter] = useState("ALL");
    const [areaFilter, setAreaFilter] = useState("ALL");
    const [silhouetteFilter, setSilhouetteFilter] = useState("ALL");
    const [sortBy, setSortBy] = useState("value_desc");

    const filtered = useMemo(() => {
        const list = ALL_ITEMS.filter((item) => {
            if (qualityFilter !== "ALL" && item.quality !== qualityFilter) return false;
            if (categoryFilter !== "ALL" && item.category !== categoryFilter) return false;
            if (areaFilter !== "ALL" && item.area !== Number(areaFilter)) return false;
            if (silhouetteFilter !== "ALL" && item.silhouette !== silhouetteFilter) return false;
            return true;
        });

        list.sort((a, b) => {
            if (sortBy === "value_desc") return b.value - a.value;
            if (sortBy === "value_asc") return a.value - b.value;
            if (sortBy === "area_desc") return b.area - a.area || b.value - a.value;
            return a.area - b.area || b.value - a.value;
        });

        return list;
    }, [qualityFilter, categoryFilter, areaFilter, silhouetteFilter, sortBy]);

    return (
        <div className="bg-panel border border-line rounded-[14px] p-4.5">
            <div className="flex items-center justify-between gap-2.5 mb-3.5">
                <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-ink-primary m-0">
                    <PackageSearch size={16} className="text-volt" />
                    Kho dữ liệu vật phẩm từ bet.json ({filtered.length}/{ALL_ITEMS.length} món)
                </h2>
            </div>

            <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2.5 mb-4">
                <div>
                    <label
                        className="block text-xs font-semibold text-ink-secondary mb-1.5"
                        htmlFor="cat-q">
                        Phẩm chất
                    </label>
                    <select
                        id="cat-q"
                        className={SELECT_CLASS}
                        value={qualityFilter}
                        onChange={(e) => setQualityFilter(e.target.value)}>
                        <option value="ALL">Tất cả (5 phẩm chất)</option>
                        {QUALITIES.map((q) => (
                            <option key={q} value={q}>
                                Cấp {q}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label
                        className="block text-xs font-semibold text-ink-secondary mb-1.5"
                        htmlFor="cat-c">
                        Phân loại
                    </label>
                    <select
                        id="cat-c"
                        className={SELECT_CLASS}
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}>
                        <option value="ALL">Tất cả (6 phân loại)</option>
                        {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                                {c}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label
                        className="block text-xs font-semibold text-ink-secondary mb-1.5"
                        htmlFor="cat-a">
                        Số ô chiếm dụng
                    </label>
                    <select
                        id="cat-a"
                        className={SELECT_CLASS}
                        value={areaFilter}
                        onChange={(e) => setAreaFilter(e.target.value)}>
                        <option value="ALL">Tất cả diện tích</option>
                        {AREAS.map((a) => (
                            <option key={a} value={a}>
                                {a} ô
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label
                        className="block text-xs font-semibold text-ink-secondary mb-1.5"
                        htmlFor="cat-sil">
                        Kích thước (ngang × dọc)
                    </label>
                    <select
                        id="cat-sil"
                        className={SELECT_CLASS}
                        value={silhouetteFilter}
                        onChange={(e) => setSilhouetteFilter(e.target.value)}>
                        <option value="ALL">Tất cả kích thước</option>
                        {SILHOUETTES.map((s) => (
                            <option key={s} value={s}>
                                {s}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label
                        className="block text-xs font-semibold text-ink-secondary mb-1.5"
                        htmlFor="cat-s">
                        Sắp xếp
                    </label>
                    <select
                        id="cat-s"
                        className={SELECT_CLASS}
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}>
                        <option value="value_desc">Giá trị: Cao → Thấp</option>
                        <option value="value_asc">Giá trị: Thấp → Cao</option>
                        <option value="area_desc">Số ô: Lớn → Nhỏ</option>
                        <option value="area_asc">Số ô: Nhỏ → Lớn</option>
                    </select>
                </div>
            </div>

            <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2.5">
                {filtered.map((item) => (
                    <div
                        key={item.id}
                        className="bg-card border border-line rounded-[10px] p-3 flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                            <QualityBadge quality={item.quality} />
                            <span className="font-mono tabular-nums text-xs text-ink-secondary">
                                {item.silhouette} ({item.area} ô)
                            </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                            {item.icon ? (
                                <img
                                    src={item.icon}
                                    alt=""
                                    className="w-9.5 h-9.5 object-contain rounded-md"
                                />
                            ) : (
                                <div
                                    className="inline-grid gap-0.5 p-1 bg-page rounded-[5px] border border-line"
                                    style={{
                                        gridTemplateColumns: `repeat(${item.width}, 8px)`,
                                        gridTemplateRows: `repeat(${item.height}, 8px)`,
                                    }}>
                                    {Array.from({ length: item.area }, (_, i) => (
                                        <span key={i} className="w-2 h-2 rounded-[1.5px] bg-cyan" />
                                    ))}
                                </div>
                            )}

                            <div className="min-w-0">
                                <div className="text-[12.5px] text-ink-secondary font-medium">
                                    {item.category}
                                </div>
                                <div className="font-mono tabular-nums text-[15.5px] font-bold">
                                    {formatCoin(item.value)}
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
