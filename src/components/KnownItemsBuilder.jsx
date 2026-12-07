import { useMemo, useState } from "react";
import { PackagePlus, Plus, RotateCcw, Trash2 } from "lucide-react";
import { ALL_ITEMS, CATEGORIES, QUALITIES, SILHOUETTES, formatCoin } from "../data/items.js";
import QualityBadge from "./QualityBadge.jsx";

const QUALITY_PILL_ACTIVE = {
    Z: "bg-q-z-bg border-q-z text-q-z",
    S: "bg-q-s-bg border-q-s text-q-s",
    A: "bg-q-a-bg border-q-a text-q-a",
    B: "bg-q-b-bg border-q-b text-q-b",
    C: "bg-q-c-bg border-q-c text-q-c",
};

const INPUT_CLASS =
    "w-full bg-card text-ink-primary border border-line rounded-[9px] px-3 py-[9px] text-[13.5px] outline-none transition-[border-color,box-shadow] duration-150 focus:border-volt focus:shadow-[0_0_0_2px_var(--color-volt-dim)]";

export default function KnownItemsBuilder({
    knownItems,
    onAddKnownItem,
    onRemoveKnownItem,
    onClearKnownItems,
}) {
    const [mode, setMode] = useState("exact");

    const [filterQuality, setFilterQuality] = useState("ALL");
    const [filterCategory, setFilterCategory] = useState("ALL");
    const [filterSilhouette, setFilterSilhouette] = useState("ALL");
    const [selectedItemId, setSelectedItemId] = useState(() => ALL_ITEMS[0]?.id ?? 0);
    const [exactCount, setExactCount] = useState(1);

    const [partialQuality, setPartialQuality] = useState("");
    const [partialCategory, setPartialCategory] = useState("");
    const [partialSilhouette, setPartialSilhouette] = useState("");
    const [partialCount, setPartialCount] = useState(1);

    const filteredExactItems = useMemo(() => {
        return ALL_ITEMS.filter((it) => {
            if (filterQuality !== "ALL" && it.quality !== filterQuality) return false;
            if (filterCategory !== "ALL" && it.category !== filterCategory) return false;
            if (filterSilhouette !== "ALL" && it.silhouette !== filterSilhouette) return false;
            return true;
        });
    }, [filterQuality, filterCategory, filterSilhouette]);

    const activeSelectedItem = useMemo(() => {
        return (
            filteredExactItems.find((it) => it.id === Number(selectedItemId)) ||
            filteredExactItems[0] ||
            null
        );
    }, [filteredExactItems, selectedItemId]);

    const hasAtLeastOnePartial = Boolean(partialQuality || partialCategory || partialSilhouette);

    const partialMatches = useMemo(() => {
        if (!hasAtLeastOnePartial) return [];
        return ALL_ITEMS.filter((it) => {
            if (partialQuality && it.quality !== partialQuality) return false;
            if (partialCategory && it.category !== partialCategory) return false;
            if (partialSilhouette && it.silhouette !== partialSilhouette) return false;
            return true;
        });
    }, [hasAtLeastOnePartial, partialQuality, partialCategory, partialSilhouette]);

    const partialPriceHint = useMemo(() => {
        if (partialMatches.length === 0) return null;
        const vals = partialMatches.map((it) => it.value);
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        return min === max ? `${formatCoin(min)} Xu` : `${formatCoin(min)} – ${formatCoin(max)} Xu`;
    }, [partialMatches]);

    const handleSubmitExact = (e) => {
        e.preventDefault();
        if (!activeSelectedItem) return;
        onAddKnownItem({
            id: `ki-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            mode: "exact",
            quality: activeSelectedItem.quality,
            category: activeSelectedItem.category,
            silhouette: activeSelectedItem.silhouette,
            value: activeSelectedItem.value,
            icon: activeSelectedItem.icon || "",
            count: Math.max(1, Math.floor(Number(exactCount) || 1)),
        });
    };

    const handleSubmitPartial = (e) => {
        e.preventDefault();
        if (!hasAtLeastOnePartial || partialMatches.length === 0) return;
        onAddKnownItem({
            id: `ki-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            mode: "partial",
            quality: partialQuality || null,
            category: partialCategory || null,
            silhouette: partialSilhouette || null,
            count: Math.max(1, Math.floor(Number(partialCount) || 1)),
        });
    };

    return (
        <div className="bg-panel border border-line rounded-[14px] p-4.5 mt-4">
            <div className="flex items-center justify-between gap-2.5 mb-3.5">
                <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-ink-primary m-0">
                    <PackagePlus size={16} className="text-volt" />
                    Vật phẩm đã biết trong hòm
                </h2>
                {knownItems.length > 0 && (
                    <button
                        type="button"
                        className="inline-flex items-center justify-center gap-1.75 px-2.5 py-1.25 rounded-[7px] border border-line bg-elevated text-ink-primary text-xs font-semibold cursor-pointer transition-all duration-150 hover:border-line-strong hover:bg-[#272c3b]"
                        onClick={onClearKnownItems}
                        title="Xóa toàn bộ vật phẩm đã thêm">
                        <RotateCcw size={13} />
                        Xóa hết
                    </button>
                )}
            </div>

            <div className="flex flex-wrap gap-1.5 mb-3.5">
                <button
                    type="button"
                    className={`px-3 py-1.5 rounded-lg border text-[12.5px] font-semibold cursor-pointer transition-all duration-150 ${
                        mode === "exact"
                            ? "bg-volt-dim border-volt text-volt"
                            : "border-line bg-card text-ink-secondary hover:border-line-strong hover:text-ink-primary"
                    }`}
                    onClick={() => setMode("exact")}>
                    1. Chọn đúng sản phẩm (100%)
                </button>
                <button
                    type="button"
                    className={`px-3 py-1.5 rounded-lg border text-[12.5px] font-semibold cursor-pointer transition-all duration-150 ${
                        mode === "partial"
                            ? "bg-volt-dim border-volt text-volt"
                            : "border-line bg-card text-ink-secondary hover:border-line-strong hover:text-ink-primary"
                    }`}
                    onClick={() => setMode("partial")}>
                    2. Theo gợi ý (1–3 tiêu chí)
                </button>
            </div>

            {mode === "exact" ? (
                <form onSubmit={handleSubmitExact}>
                    <div className="grid grid-cols-1 min-[541px]:grid-cols-2 gap-2.5 mb-2.5">
                        <div>
                            <label
                                className="block text-xs font-semibold text-ink-secondary mb-1.5"
                                htmlFor="ki-ex-q">
                                Lọc phẩm chất
                            </label>
                            <select
                                id="ki-ex-q"
                                className={INPUT_CLASS}
                                value={filterQuality}
                                onChange={(e) => setFilterQuality(e.target.value)}>
                                <option value="ALL">Tất cả</option>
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
                                htmlFor="ki-ex-s">
                                Lọc kích thước
                            </label>
                            <select
                                id="ki-ex-s"
                                className={`${INPUT_CLASS} font-mono tabular-nums`}
                                value={filterSilhouette}
                                onChange={(e) => setFilterSilhouette(e.target.value)}>
                                <option value="ALL">Tất cả</option>
                                {SILHOUETTES.map((s) => (
                                    <option key={s} value={s}>
                                        {s}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="mb-3">
                        <label
                            className="block text-xs font-semibold text-ink-secondary mb-1.5"
                            htmlFor="ki-ex-c">
                            Lọc phân loại
                        </label>
                        <select
                            id="ki-ex-c"
                            className={INPUT_CLASS}
                            value={filterCategory}
                            onChange={(e) => setFilterCategory(e.target.value)}>
                            <option value="ALL">Tất cả phân loại</option>
                            {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="mb-3">
                        <label
                            className="block text-xs font-semibold text-ink-secondary mb-1.5"
                            htmlFor="ki-ex-item">
                            Chọn sản phẩm ({filteredExactItems.length} mẫu)
                        </label>
                        <select
                            id="ki-ex-item"
                            className={INPUT_CLASS}
                            value={activeSelectedItem ? activeSelectedItem.id : ""}
                            onChange={(e) => setSelectedItemId(Number(e.target.value))}
                            disabled={filteredExactItems.length === 0}>
                            {filteredExactItems.length === 0 ? (
                                <option value="">Không có sản phẩm khớp bộ lọc</option>
                            ) : (
                                filteredExactItems.map((it) => (
                                    <option key={it.id} value={it.id}>
                                        [{it.quality}] {formatCoin(it.value)} Xu • {it.silhouette} •{" "}
                                        {it.category}
                                    </option>
                                ))
                            )}
                        </select>
                    </div>

                    {activeSelectedItem && (
                        <div className="flex items-center justify-between gap-2.5 px-3 py-2.5 mb-3 bg-elevated border border-line rounded-[10px]">
                            <div className="flex items-center gap-2.5 min-w-0">
                                {activeSelectedItem.icon ? (
                                    <img
                                        src={activeSelectedItem.icon}
                                        alt=""
                                        className="w-8.5 h-8.5 object-contain rounded-md"
                                    />
                                ) : (
                                    <span className="font-mono tabular-nums px-2 py-1 rounded-md bg-page border border-line-strong text-[12.5px] font-bold text-volt whitespace-nowrap">
                                        {formatCoin(activeSelectedItem.value)} Xu
                                    </span>
                                )}
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <QualityBadge quality={activeSelectedItem.quality} />
                                        <span className="font-mono tabular-nums text-xs text-cyan">
                                            {activeSelectedItem.silhouette}
                                        </span>
                                    </div>
                                    <div className="text-xs text-ink-secondary truncate">
                                        {activeSelectedItem.category}
                                    </div>
                                </div>
                            </div>

                            <div className="w-19.5 shrink-0">
                                <label
                                    className="block text-xs font-semibold text-ink-secondary mb-0.75"
                                    htmlFor="ki-ex-count">
                                    Số lượng
                                </label>
                                <input
                                    id="ki-ex-count"
                                    type="number"
                                    min={1}
                                    max={120}
                                    step={1}
                                    className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-2 py-1.5 text-[13.5px] outline-none transition-[border-color,box-shadow] duration-150 focus:border-volt focus:shadow-[0_0_0_2px_var(--color-volt-dim)] font-mono tabular-nums"
                                    value={exactCount}
                                    onChange={(e) => setExactCount(e.target.value)}
                                    required
                                />
                            </div>
                        </div>
                    )}

                    <button
                        type="submit"
                        className="w-full inline-flex items-center justify-center gap-1.75 px-3.5 py-2.25 rounded-[9px] border border-volt bg-volt text-page text-[13px] font-semibold cursor-pointer transition-all duration-150 hover:not-disabled:bg-[#dcff33] hover:not-disabled:border-[#dcff33] disabled:opacity-45 disabled:cursor-not-allowed"
                        disabled={!activeSelectedItem}>
                        <Plus size={16} />
                        Thêm sản phẩm chắc chắn vào hòm
                    </button>
                </form>
            ) : (
                <form onSubmit={handleSubmitPartial}>
                    <div className="text-[11.5px] text-ink-muted mt-0 mb-2.5 leading-[1.4]">
                        Chọn ít nhất 1 trong 3 tiêu chí (Phẩm chất, Phân loại, Kích thước). Có thể
                        để trống (“Bất kỳ”) các tiêu chí chưa biết.
                    </div>

                    <div className="mb-3">
                        <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                            Phẩm chất (tùy chọn)
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            <button
                                type="button"
                                className={`px-3 py-1.5 rounded-lg border text-[12.5px] font-semibold cursor-pointer transition-all duration-150 ${
                                    partialQuality === ""
                                        ? "bg-volt-dim border-volt text-volt"
                                        : "border-line bg-card text-ink-secondary hover:border-line-strong hover:text-ink-primary"
                                }`}
                                onClick={() => setPartialQuality("")}>
                                Bất kỳ
                            </button>
                            {QUALITIES.map((q) => (
                                <button
                                    key={q}
                                    type="button"
                                    className={`px-3 py-1.5 rounded-lg border text-[12.5px] font-semibold cursor-pointer transition-all duration-150 ${
                                        partialQuality === q
                                            ? QUALITY_PILL_ACTIVE[q]
                                            : "border-line bg-card text-ink-secondary hover:border-line-strong hover:text-ink-primary"
                                    }`}
                                    onClick={() => setPartialQuality(q)}>
                                    {q}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="mb-3">
                        <label
                            className="block text-xs font-semibold text-ink-secondary mb-1.5"
                            htmlFor="ki-pt-cat">
                            Phân loại (tùy chọn)
                        </label>
                        <select
                            id="ki-pt-cat"
                            className={INPUT_CLASS}
                            value={partialCategory}
                            onChange={(e) => setPartialCategory(e.target.value)}>
                            <option value="">Bất kỳ phân loại</option>
                            {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="grid grid-cols-1 min-[541px]:grid-cols-2 gap-2.5">
                        <div className="mb-3">
                            <label
                                className="block text-xs font-semibold text-ink-secondary mb-1.5"
                                htmlFor="ki-pt-sil">
                                Kích thước (tùy chọn)
                            </label>
                            <select
                                id="ki-pt-sil"
                                className={`${INPUT_CLASS} font-mono tabular-nums`}
                                value={partialSilhouette}
                                onChange={(e) => setPartialSilhouette(e.target.value)}>
                                <option value="">Bất kỳ kích thước</option>
                                {SILHOUETTES.map((s) => (
                                    <option key={s} value={s}>
                                        {s}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="mb-3">
                            <label
                                className="block text-xs font-semibold text-ink-secondary mb-1.5"
                                htmlFor="ki-pt-count">
                                Số lượng
                            </label>
                            <input
                                id="ki-pt-count"
                                type="number"
                                min={1}
                                max={120}
                                step={1}
                                className={`${INPUT_CLASS} font-mono tabular-nums`}
                                value={partialCount}
                                onChange={(e) => setPartialCount(e.target.value)}
                                required
                            />
                        </div>
                    </div>

                    <div
                        className={`text-[11.5px] -mt-1 mb-2.5 leading-[1.4] ${
                            !hasAtLeastOnePartial || partialMatches.length === 0
                                ? "text-danger"
                                : "text-ink-secondary"
                        }`}>
                        {!hasAtLeastOnePartial
                            ? "Vui lòng chọn tối thiểu 1 trong 3 tiêu chí ở trên."
                            : partialMatches.length === 0
                              ? "Không có vật phẩm nào trong bet.json khớp tổ hợp tiêu chí này."
                              : `Khớp ${partialMatches.length} mẫu trong bet.json (${partialPriceHint}).`}
                    </div>

                    <button
                        type="submit"
                        className="w-full inline-flex items-center justify-center gap-1.75 px-3.5 py-2.25 rounded-[9px] border border-volt bg-volt text-page text-[13px] font-semibold cursor-pointer transition-all duration-150 hover:not-disabled:bg-[#dcff33] hover:not-disabled:border-[#dcff33] disabled:opacity-45 disabled:cursor-not-allowed"
                        disabled={!hasAtLeastOnePartial || partialMatches.length === 0}>
                        <Plus size={16} />
                        Thêm gợi ý vật phẩm vào hòm
                    </button>
                </form>
            )}

            <div className="mt-4">
                <div className="block text-xs font-semibold text-ink-secondary mb-2">
                    Vật phẩm đã thêm ({knownItems.length})
                </div>
                {knownItems.length === 0 ? (
                    <div className="text-center py-5 px-3.5 border border-dashed border-line rounded-[10px] text-ink-muted text-[12.5px]">
                        Chưa thêm vật phẩm nào. Dùng chế độ 1 nếu biết chính xác món đồ, hoặc chế độ
                        2 nếu mới biết 1–3 đặc điểm.
                    </div>
                ) : (
                    <div className="flex flex-col gap-2">
                        {knownItems.map((item) => {
                            const isExact = item.mode === "exact";
                            return (
                                <div
                                    key={item.id}
                                    className="flex items-center justify-between gap-2.5 px-3 py-2.5 bg-card border border-line rounded-[10px] transition-[border-color] duration-150 hover:border-line-strong">
                                    <div className="flex flex-col gap-0.5 min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <span
                                                className={`text-[11px] font-semibold uppercase tracking-[0.04em] ${
                                                    isExact ? "text-volt" : "text-cyan"
                                                }`}>
                                                {isExact ? "Chắc chắn 100%" : "Theo gợi ý"}
                                            </span>
                                            {item.quality && (
                                                <QualityBadge quality={item.quality} />
                                            )}
                                            {item.silhouette && (
                                                <span className="font-mono tabular-nums text-xs text-cyan">
                                                    {item.silhouette}
                                                </span>
                                            )}
                                            {isExact &&
                                                (item.icon ? (
                                                    <img
                                                        src={item.icon}
                                                        alt=""
                                                        className="w-5 h-5 object-contain"
                                                    />
                                                ) : (
                                                    <span className="font-mono tabular-nums text-xs font-bold text-volt">
                                                        {formatCoin(item.value)} Xu
                                                    </span>
                                                ))}
                                            <span className="font-mono tabular-nums text-xs font-bold">
                                                ×{item.count}
                                            </span>
                                        </div>
                                        <span className="text-[13px] font-medium text-ink-primary wrap-break-word">
                                            {item.category || "Phân loại bất kỳ"}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        className="inline-flex items-center justify-center rounded-[9px] border border-transparent bg-transparent text-ink-muted px-1.75 py-1.25 cursor-pointer transition-all duration-150 hover:bg-danger-bg hover:text-danger"
                                        onClick={() => onRemoveKnownItem(item.id)}
                                        aria-label="Xóa vật phẩm"
                                        title="Xóa vật phẩm">
                                        <Trash2 size={15} />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
