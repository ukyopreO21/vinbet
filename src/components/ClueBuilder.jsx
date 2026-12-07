import { useState } from "react";
import { Plus, Trash2, Sparkles, RotateCcw } from "lucide-react";
import { AREAS, CATEGORIES, QUALITIES, formatCoin } from "../data/items.js";
import { CLUE_TYPES, CLUE_TYPE_MAP, createDefaultDraft, formatClueText } from "../solver/clues.js";

const QUALITY_PILL_ACTIVE = {
    Z: "bg-q-z-bg border-q-z text-q-z",
    S: "bg-q-s-bg border-q-s text-q-s",
    A: "bg-q-a-bg border-q-a text-q-a",
    B: "bg-q-b-bg border-q-b text-q-b",
    C: "bg-q-c-bg border-q-c text-q-c",
};

const INPUT_CLASS =
    "w-full bg-card text-ink-primary border border-line rounded-[9px] px-3 py-[9px] text-[13.5px] outline-none transition-[border-color,box-shadow] duration-150 focus:border-volt focus:shadow-[0_0_0_2px_var(--color-volt-dim)]";

export default function ClueBuilder({ clues, onAddClue, onRemoveClue, onClearClues }) {
    const [draft, setDraft] = useState(() => createDefaultDraft("highest_quality"));
    const selectedType = CLUE_TYPE_MAP[draft.type] || CLUE_TYPES[0];
    const params = selectedType.params;

    const handleTypeChange = (nextType) => {
        setDraft((prev) => ({
            ...prev,
            type: nextType,
        }));
    };

    const handleAvgChange = (raw) => {
        if (raw === "" || /^\d*(\.\d{0,2})?$/.test(raw)) {
            setDraft((d) => ({ ...d, avgValue: raw }));
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        const payload = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: draft.type,
        };
        if (params.includes("quality")) payload.quality = draft.quality;
        if (params.includes("category")) payload.category = draft.category;
        if (params.includes("area")) payload.area = Number(draft.area);
        if (params.includes("count"))
            payload.count = Math.max(0, Math.floor(Number(draft.count) || 0));
        if (params.includes("value"))
            payload.value = Math.max(0, Math.round(Number(draft.value) || 0));
        if (params.includes("areaValue"))
            payload.areaValue = Math.max(0, Math.floor(Number(draft.areaValue) || 0));
        if (params.includes("avgValue")) {
            const parsed = Math.max(0, Number(draft.avgValue) || 0);
            payload.avgValue = Math.round(parsed * 100) / 100;
        }

        onAddClue(payload);
    };

    return (
        <div className="bg-panel border border-line rounded-[14px] p-4.5">
            <div className="flex items-center justify-between gap-2.5 mb-3.5">
                <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-ink-primary m-0">
                    <Sparkles size={16} className="text-volt" />
                    Gợi ý hòm đồ (Clues)
                </h2>
                {clues.length > 0 && (
                    <button
                        type="button"
                        className="inline-flex items-center justify-center gap-1.75 px-2.5 py-1.25 rounded-[7px] border border-line bg-elevated text-ink-primary text-xs font-semibold cursor-pointer transition-all duration-150 hover:border-line-strong hover:bg-[#272c3b]"
                        onClick={onClearClues}
                        title="Xóa toàn bộ gợi ý">
                        <RotateCcw size={13} />
                        Xóa hết
                    </button>
                )}
            </div>

            <form onSubmit={handleSubmit}>
                <div className="mb-3">
                    <label
                        className="block text-xs font-semibold text-ink-secondary mb-1.5"
                        htmlFor="clue-type-select">
                        Loại gợi ý ({CLUE_TYPES.length} loại hiện có)
                    </label>
                    <select
                        id="clue-type-select"
                        className={INPUT_CLASS}
                        value={draft.type}
                        onChange={(e) => handleTypeChange(e.target.value)}>
                        {CLUE_TYPES.map((t) => (
                            <option key={t.id} value={t.id}>
                                {t.label}
                            </option>
                        ))}
                    </select>
                    <div className="text-[11.5px] text-ink-muted mt-1.25 leading-[1.4]">
                        {selectedType.description}
                    </div>
                </div>

                {params.includes("quality") && (
                    <div className="mb-3">
                        <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                            Chọn phẩm chất (X)
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {QUALITIES.map((q) => (
                                <button
                                    key={q}
                                    type="button"
                                    className={`px-3 py-1.5 rounded-lg border text-[12.5px] font-semibold cursor-pointer transition-all duration-150 ${
                                        draft.quality === q
                                            ? QUALITY_PILL_ACTIVE[q]
                                            : "border-line bg-card text-ink-secondary hover:border-line-strong hover:text-ink-primary"
                                    }`}
                                    onClick={() => setDraft((d) => ({ ...d, quality: q }))}>
                                    {q}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {params.includes("category") && (
                    <div className="mb-3">
                        <label
                            className="block text-xs font-semibold text-ink-secondary mb-1.5"
                            htmlFor="clue-category-select">
                            Chọn phân loại (X)
                        </label>
                        <select
                            id="clue-category-select"
                            className={INPUT_CLASS}
                            value={draft.category}
                            onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}>
                            {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                {params.includes("area") && (
                    <div className="mb-3">
                        <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                            Chọn số ô chiếm dụng (X)
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {AREAS.map((a) => (
                                <button
                                    key={a}
                                    type="button"
                                    className={`px-3 py-1.5 rounded-lg border text-[12.5px] font-semibold font-mono tabular-nums cursor-pointer transition-all duration-150 ${
                                        draft.area === a
                                            ? "bg-volt-dim border-volt text-volt"
                                            : "border-line bg-card text-ink-secondary hover:border-line-strong hover:text-ink-primary"
                                    }`}
                                    onClick={() => setDraft((d) => ({ ...d, area: a }))}>
                                    {a} ô
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {params.includes("count") && (
                    <div className="mb-3">
                        <label
                            className="block text-xs font-semibold text-ink-secondary mb-1.5"
                            htmlFor="clue-count-input">
                            Số lượng món đồ (X)
                        </label>
                        <input
                            id="clue-count-input"
                            type="number"
                            min={0}
                            max={120}
                            step={1}
                            className={`${INPUT_CLASS} font-mono tabular-nums`}
                            value={draft.count}
                            onChange={(e) => setDraft((d) => ({ ...d, count: e.target.value }))}
                            required
                        />
                    </div>
                )}

                {params.includes("areaValue") && (
                    <div className="mb-3">
                        <label
                            className="block text-xs font-semibold text-ink-secondary mb-1.5"
                            htmlFor="clue-areaval-input">
                            Tổng số ô chiếm dụng (X)
                        </label>
                        <input
                            id="clue-areaval-input"
                            type="number"
                            min={0}
                            max={120}
                            step={1}
                            className={`${INPUT_CLASS} font-mono tabular-nums`}
                            value={draft.areaValue}
                            onChange={(e) => setDraft((d) => ({ ...d, areaValue: e.target.value }))}
                            required
                        />
                    </div>
                )}

                {params.includes("value") && (
                    <div className="mb-3">
                        <label
                            className="block text-xs font-semibold text-ink-secondary mb-1.5"
                            htmlFor="clue-val-input">
                            Tổng giá trị (X)
                        </label>
                        <input
                            id="clue-val-input"
                            type="number"
                            min={0}
                            step={1}
                            className={`${INPUT_CLASS} font-mono tabular-nums`}
                            value={draft.value}
                            onChange={(e) => setDraft((d) => ({ ...d, value: e.target.value }))}
                            required
                        />
                        <div className="text-[11.5px] text-ink-muted mt-1.25 leading-[1.4] font-mono tabular-nums">
                            Hiển thị: {formatCoin(Number(draft.value) || 0)}
                        </div>
                    </div>
                )}

                {params.includes("avgValue") && (
                    <div className="mb-3">
                        <label
                            className="block text-xs font-semibold text-ink-secondary mb-1.5"
                            htmlFor="clue-avg-input">
                            Giá trị trung bình (X — tối đa 2 chữ số thập phân)
                        </label>
                        <input
                            id="clue-avg-input"
                            type="number"
                            min={0}
                            step="0.01"
                            className={`${INPUT_CLASS} font-mono tabular-nums`}
                            value={draft.avgValue}
                            onChange={(e) => handleAvgChange(e.target.value)}
                            required
                        />
                        <div className="text-[11.5px] text-ink-muted mt-1.25 leading-[1.4] font-mono tabular-nums">
                            Hiển thị:{" "}
                            {new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(
                                Number(draft.avgValue) || 0,
                            )}
                        </div>
                    </div>
                )}

                <button
                    type="submit"
                    className="w-full mt-1 inline-flex items-center justify-center gap-1.75 px-3.5 py-2.25 rounded-[9px] border border-volt bg-volt text-page text-[13px] font-semibold cursor-pointer transition-all duration-150 hover:bg-[#dcff33] hover:border-[#dcff33]">
                    <Plus size={16} />
                    Thêm gợi ý vào hòm
                </button>
            </form>

            <div className="mt-4.5">
                <div className="block text-xs font-semibold text-ink-secondary mb-2">
                    Danh sách gợi ý đang áp dụng ({clues.length})
                </div>
                {clues.length === 0 ? (
                    <div className="text-center py-5 px-3.5 border border-dashed border-line rounded-[10px] text-ink-muted text-[12.5px]">
                        Chưa có gợi ý nào. Hãy chọn loại gợi ý ở trên và nhập thông tin bạn nhận
                        được trong game.
                    </div>
                ) : (
                    <div className="flex flex-col gap-2">
                        {clues.map((clue) => (
                            <div
                                key={clue.id}
                                className="flex items-center justify-between gap-2.5 px-3 py-2.5 bg-card border border-line rounded-[10px] transition-[border-color] duration-150 hover:border-line-strong">
                                <div className="flex flex-col gap-0.5 min-w-0">
                                    <span className="text-[11px] font-semibold text-cyan uppercase tracking-[0.04em]">
                                        {CLUE_TYPE_MAP[clue.type]?.shortLabel || clue.type}
                                    </span>
                                    <span className="text-[13px] font-medium text-ink-primary wrap-break-word">
                                        {formatClueText(clue)}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    className="inline-flex items-center justify-center rounded-[9px] border border-transparent bg-transparent text-ink-muted px-1.75 py-1.25 cursor-pointer transition-all duration-150 hover:bg-danger-bg hover:text-danger"
                                    onClick={() => onRemoveClue(clue.id)}
                                    aria-label="Xóa gợi ý"
                                    title="Xóa gợi ý">
                                    <Trash2 size={15} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
