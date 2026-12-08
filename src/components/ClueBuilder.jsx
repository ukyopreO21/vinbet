import { useMemo, useState } from "react";
import { Plus, Trash2, Sparkles, RotateCcw } from "lucide-react";
import { AREAS, CATEGORIES, formatCoin } from "../data/items.js";
import { CLUE_TYPES, CLUE_TYPE_MAP, formatClueText } from "../solver/clues.js";
import QualitySelector from "./QualitySelector.jsx";

const INPUT_CLASS =
    "w-full bg-card text-ink-primary border border-line rounded-[9px] px-3 py-[9px] text-[13.5px] outline-none transition-[border-color,box-shadow] duration-150 focus:border-volt focus:shadow-[0_0_0_2px_var(--color-volt-dim)]";

function hasExactParams(params, expected) {
    return params.length === expected.length && expected.every((p) => params.includes(p));
}

const TOP_CLUE_SPEC = {
    label: "Phẩm chất cao nhất trong hòm",
    match: (t) => hasExactParams(t.params, ["quality"]),
};

const CLUE_GROUP_SPECS = [
    {
        id: "count",
        label: "Tổng số lượng",
        items: [
            { label: "Tất cả vật", match: (t) => hasExactParams(t.params, ["count"]) },
            {
                label: "Theo phân loại",
                match: (t) => hasExactParams(t.params, ["category", "count"]),
            },
            {
                label: "Theo phẩm chất",
                match: (t) => hasExactParams(t.params, ["quality", "count"]),
            },
            { label: "Chiếm X ô", match: (t) => hasExactParams(t.params, ["area", "count"]) },
        ],
    },
    {
        id: "value",
        label: "Tổng giá trị",
        items: [
            {
                label: "Theo phẩm chất",
                match: (t) => hasExactParams(t.params, ["quality", "value"]),
            },
            {
                label: "Theo phân loại",
                match: (t) => hasExactParams(t.params, ["category", "value"]),
            },
            { label: "Chiếm X ô", match: (t) => hasExactParams(t.params, ["area", "value"]) },
        ],
    },
    {
        id: "area",
        label: "Tổng số ô",
        items: [
            {
                label: "Theo phẩm chất",
                match: (t) => hasExactParams(t.params, ["quality", "areaValue"]),
            },
            {
                label: "Theo phân loại",
                match: (t) => hasExactParams(t.params, ["category", "areaValue"]),
            },
            {
                label: "Vật ngẫu nhiên phẩm chất cao nhất",
                match: (t) =>
                    hasExactParams(t.params, ["area"]) || hasExactParams(t.params, ["areaValue"]),
            },
        ],
    },
    {
        id: "avg",
        label: "Giá trị trung bình",
        items: [
            {
                label: "Theo phẩm chất",
                match: (t) => hasExactParams(t.params, ["quality", "avgValue"]),
            },
            {
                label: "Theo phân loại",
                match: (t) => hasExactParams(t.params, ["category", "avgValue"]),
            },
            { label: "Chiếm X ô", match: (t) => hasExactParams(t.params, ["area", "avgValue"]) },
            { label: "Mỗi ô trong hòm", match: (t) => hasExactParams(t.params, ["avgValue"]) },
        ],
    },
];

const EMPTY_DRAFT_FIELDS = {
    quality: "",
    category: "",
    area: "",
    count: "",
    value: "",
    areaValue: "",
    avgValue: "",
};

export default function ClueBuilder({ clues, onAddClue, onRemoveClue, onClearClues }) {
    const topClue = useMemo(() => {
        const matched = CLUE_TYPES.find(TOP_CLUE_SPEC.match);
        return matched ? { label: TOP_CLUE_SPEC.label, clueType: matched } : null;
    }, []);

    const clueGroups = useMemo(
        () =>
            CLUE_GROUP_SPECS.map((group) => ({
                ...group,
                options: group.items
                    .map((item) => {
                        const matched = CLUE_TYPES.find(item.match);
                        return matched ? { label: item.label, clueType: matched } : null;
                    })
                    .filter(Boolean),
            })).filter((g) => g.options.length > 0),
        [],
    );

    const [draft, setDraft] = useState(() => ({
        type: topClue?.clueType.id || clueGroups[0]?.options[0]?.clueType.id || CLUE_TYPES[0]?.id,
        ...EMPTY_DRAFT_FIELDS,
    }));

    const selectedType = CLUE_TYPE_MAP[draft.type] || CLUE_TYPES[0];
    const params = selectedType?.params || [];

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

    const isDraftValid = useMemo(() => {
        if (!selectedType) return false;
        return params.every((p) => {
            const val = draft[p];
            if (val === "" || val === null || val === undefined) return false;
            if (["count", "value", "areaValue", "avgValue", "area"].includes(p)) {
                const num = Number(val);
                return Number.isFinite(num) && num >= 0;
            }
            return true;
        });
    }, [selectedType, params, draft]);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!isDraftValid) return;

        const payload = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: draft.type,
        };
        if (params.includes("quality")) payload.quality = draft.quality;
        if (params.includes("category")) payload.category = draft.category;
        if (params.includes("area")) payload.area = Number(draft.area);
        if (params.includes("count")) payload.count = Math.max(0, Math.floor(Number(draft.count)));
        if (params.includes("value")) payload.value = Math.max(0, Math.round(Number(draft.value)));
        if (params.includes("areaValue"))
            payload.areaValue = Math.max(0, Math.floor(Number(draft.areaValue)));
        if (params.includes("avgValue")) {
            const parsed = Math.max(0, Number(draft.avgValue));
            payload.avgValue = Math.round(parsed * 100) / 100;
        }

        onAddClue(payload);
        setDraft((prev) => ({
            type: prev.type,
            ...EMPTY_DRAFT_FIELDS,
        }));
    };

    const isHighestQualitySingleItemArea =
        (params.includes("areaValue") || params.includes("area")) &&
        !params.includes("quality") &&
        !params.includes("category") &&
        !params.includes("count") &&
        !params.includes("value") &&
        !params.includes("avgValue");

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
                {/* 1 nút dài duy nhất ở trên cùng */}
                {topClue && (
                    <div className="mb-2.5">
                        <button
                            type="button"
                            onClick={() => handleTypeChange(topClue.clueType.id)}
                            className={`w-full text-left px-3 py-2 rounded-[9px] border text-[12.5px] font-medium cursor-pointer transition-all duration-150 ${
                                draft.type === topClue.clueType.id
                                    ? "bg-volt-dim border-volt text-volt font-semibold"
                                    : "bg-card border-line text-ink-secondary hover:border-line-strong hover:text-ink-primary"
                            }`}>
                            {topClue.label}
                        </button>
                    </div>
                )}

                {/* 4 nhóm chia cột, các nút bên trong xếp dọc */}
                <div className="grid grid-cols-2 gap-2 mb-3">
                    {clueGroups.map((group) => (
                        <div
                            key={group.id}
                            className="bg-page/45 border border-line/80 rounded-[10px] p-2.5 flex flex-col">
                            <div className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.03em] mb-1.5">
                                {group.label}
                            </div>
                            <div className="flex flex-col gap-1">
                                {group.options.map(({ label, clueType }) => {
                                    const active = draft.type === clueType.id;
                                    return (
                                        <button
                                            key={clueType.id}
                                            type="button"
                                            onClick={() => handleTypeChange(clueType.id)}
                                            className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[12px] leading-snug font-medium cursor-pointer transition-all duration-150 ${
                                                active
                                                    ? "bg-volt-dim border-volt text-volt font-semibold"
                                                    : "bg-card border-line text-ink-secondary hover:border-line-strong hover:text-ink-primary"
                                            }`}>
                                            {label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>

                {selectedType?.description && (
                    <div className="text-[11.5px] text-ink-muted mb-3 leading-[1.4]">
                        {selectedType.description}
                    </div>
                )}

                {/* Tham số nhập liệu (không có giá trị mặc định) */}
                {params.includes("quality") && (
                    <div className="mb-3">
                        <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                            Chọn phẩm chất (X)
                        </label>
                        <QualitySelector
                            value={draft.quality}
                            onChange={(q) => setDraft((d) => ({ ...d, quality: q }))}
                        />
                    </div>
                )}

                {params.includes("category") && (
                    <div className="mb-3">
                        <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                            Chọn phân loại (X)
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                            {CATEGORIES.map((c) => {
                                const active = draft.category === c;
                                return (
                                    <button
                                        key={c}
                                        type="button"
                                        onClick={() => setDraft((d) => ({ ...d, category: c }))}
                                        className={`px-2.5 py-1.75 rounded-lg border text-left text-[12px] font-medium truncate cursor-pointer transition-all duration-150 ${
                                            active
                                                ? "bg-volt-dim border-volt text-volt font-semibold"
                                                : "bg-card border-line text-ink-secondary hover:border-line-strong hover:text-ink-primary"
                                        }`}
                                        title={c}>
                                        {c}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {params.includes("area") && (
                    <div className="mb-3">
                        <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                            {isHighestQualitySingleItemArea
                                ? "Số ô vật phẩm ngẫu nhiên có phẩm chất cao nhất (X)"
                                : "Chọn số ô chiếm dụng (X)"}
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {AREAS.map((a) => (
                                <button
                                    key={a}
                                    type="button"
                                    className={`px-3 py-1.5 rounded-lg border text-[12.5px] font-semibold font-mono tabular-nums cursor-pointer transition-all duration-150 ${
                                        Number(draft.area) === a && draft.area !== ""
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
                            placeholder="Nhập số lượng..."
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
                            {isHighestQualitySingleItemArea
                                ? "Số ô vật phẩm ngẫu nhiên có phẩm chất cao nhất (X)"
                                : "Tổng số ô chiếm dụng (X)"}
                        </label>
                        {isHighestQualitySingleItemArea && (
                            <div className="flex flex-wrap gap-1.5 mb-2">
                                {AREAS.map((a) => (
                                    <button
                                        key={a}
                                        type="button"
                                        onClick={() =>
                                            setDraft((d) => ({ ...d, areaValue: String(a) }))
                                        }
                                        className={`px-3 py-1.5 rounded-lg border text-[12.5px] font-semibold font-mono tabular-nums cursor-pointer transition-all duration-150 ${
                                            Number(draft.areaValue) === a && draft.areaValue !== ""
                                                ? "bg-volt-dim border-volt text-volt"
                                                : "border-line bg-card text-ink-secondary hover:border-line-strong hover:text-ink-primary"
                                        }`}>
                                        {a} ô
                                    </button>
                                ))}
                            </div>
                        )}
                        <input
                            id="clue-areaval-input"
                            type="number"
                            min={0}
                            max={120}
                            step={1}
                            placeholder={
                                isHighestQualitySingleItemArea
                                    ? "Hoặc nhập số ô..."
                                    : "Nhập tổng số ô..."
                            }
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
                            placeholder="Nhập tổng giá trị..."
                            className={`${INPUT_CLASS} font-mono tabular-nums`}
                            value={draft.value}
                            onChange={(e) => setDraft((d) => ({ ...d, value: e.target.value }))}
                            required
                        />
                        {draft.value !== "" && (
                            <div className="text-[11.5px] text-ink-muted mt-1.25 leading-[1.4] font-mono tabular-nums">
                                Hiển thị: {formatCoin(Number(draft.value) || 0)}
                            </div>
                        )}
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
                            placeholder="Nhập giá trị trung bình..."
                            className={`${INPUT_CLASS} font-mono tabular-nums`}
                            value={draft.avgValue}
                            onChange={(e) => handleAvgChange(e.target.value)}
                            required
                        />
                        {draft.avgValue !== "" && (
                            <div className="text-[11.5px] text-ink-muted mt-1.25 leading-[1.4] font-mono tabular-nums">
                                Hiển thị:{" "}
                                {new Intl.NumberFormat("vi-VN", {
                                    maximumFractionDigits: 2,
                                }).format(Number(draft.avgValue) || 0)}
                            </div>
                        )}
                    </div>
                )}

                <button
                    type="submit"
                    disabled={!isDraftValid}
                    className="w-full mt-1 inline-flex items-center justify-center gap-1.75 px-3.5 py-2.25 rounded-[9px] border border-volt bg-volt text-page text-[13px] font-semibold cursor-pointer transition-all duration-150 hover:bg-[#dcff33] hover:border-[#dcff33] disabled:opacity-40 disabled:cursor-not-allowed">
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
