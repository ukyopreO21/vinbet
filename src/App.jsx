import { useEffect, useRef, useState } from "react";
import {
    AlertTriangle,
    Calculator,
    CheckCircle2,
    Layers,
    Package,
    SlidersHorizontal,
    TrendingUp,
} from "lucide-react";
import {
    ALL_ITEMS,
    DEFAULT_MAX_OCCUPIED_CELLS,
    DEFAULT_MIN_OCCUPIED_CELLS,
    formatCoin,
} from "./data/items.js";
import ClueBuilder from "./components/ClueBuilder.jsx";
import ItemCatalog from "./components/ItemCatalog.jsx";
import KnownItemsBuilder from "./components/KnownItemsBuilder.jsx";
import PriceOptionsPanel from "./components/PriceOptionsPanel.jsx";
import QualityBadge from "./components/QualityBadge.jsx";

const STORAGE_KEY = "zzz_34_auction_estimator_v2";

function loadSavedState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

export default function App() {
    const saved = loadSavedState();
    const [activeTab, setActiveTab] = useState("estimator");
    const [clues, setClues] = useState(() => saved?.clues || []);
    const [knownItems, setKnownItems] = useState(() => saved?.knownItems || []);
    const [options, setOptions] = useState(() => ({
        minArea: saved?.options?.minArea ?? DEFAULT_MIN_OCCUPIED_CELLS,
        maxArea: saved?.options?.maxArea ?? DEFAULT_MAX_OCCUPIED_CELLS,
    }));

    const [solveState, setSolveState] = useState({
        loading: true,
        result: null,
        elapsedMs: null,
        error: null,
    });

    const workerRef = useRef(null);
    const reqIdRef = useRef(0);

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ clues, knownItems, options }));
        } catch {
            // Ignore storage quota errors
        }
    }, [clues, knownItems, options]);

    useEffect(() => {
        const worker = new Worker(new URL("./solver/solver.worker.js", import.meta.url), {
            type: "module",
        });
        workerRef.current = worker;

        worker.onmessage = (event) => {
            const { requestId, ok, result, elapsedMs, error } = event.data;
            if (requestId !== reqIdRef.current) return;
            if (ok) {
                setSolveState({
                    loading: false,
                    result,
                    elapsedMs,
                    error: null,
                });
            } else {
                setSolveState({
                    loading: false,
                    result: null,
                    elapsedMs: null,
                    error: error || "Lỗi không xác định khi chạy bộ giải MILP.",
                });
            }
        };

        worker.onerror = (err) => {
            setSolveState({
                loading: false,
                result: null,
                elapsedMs: null,
                error: err?.message || "Không thể khởi chạy Web Worker cho bộ giải.",
            });
        };

        return () => {
            worker.terminate();
            workerRef.current = null;
        };
    }, []);

    useEffect(() => {
        if (!workerRef.current) return;
        const nextId = ++reqIdRef.current;
        setSolveState((prev) => ({ ...prev, loading: true, error: null }));

        const timer = setTimeout(() => {
            workerRef.current?.postMessage({
                requestId: nextId,
                clues,
                knownItems,
                options,
            });
        }, 60);

        return () => clearTimeout(timer);
    }, [clues, knownItems, options]);

    const handleAddClue = (clue) => setClues((prev) => [...prev, clue]);
    const handleRemoveClue = (id) => setClues((prev) => prev.filter((c) => c.id !== id));
    const handleClearClues = () => setClues([]);

    const handleAddKnownItem = (item) => setKnownItems((prev) => [...prev, item]);
    const handleRemoveKnownItem = (id) =>
        setKnownItems((prev) => prev.filter((it) => it.id !== id));
    const handleClearKnownItems = () => setKnownItems([]);

    const res = solveState.result;
    const isExactPoint = Boolean(res?.feasible && res?.isPointExact);
    const spread = res?.feasible ? res.maxValue - res.minValue : 0;
    const midpoint = res?.feasible ? Math.round((res.minValue + res.maxValue) / 2) : 0;

    return (
        <div className="max-w-345 mx-auto px-5 pt-5 pb-12">
            <header className="relative overflow-hidden flex flex-wrap items-center justify-between gap-4 px-5 py-4 bg-panel border border-line rounded-[14px] mb-5 before:content-[''] before:absolute before:top-0 before:left-0 before:right-0 before:h-0.75 before:bg-linear-to-r before:from-volt before:via-cyan before:to-q-z">
                <div className="flex items-center gap-3.5">
                    <h1 className="m-0 text-[19px] font-bold tracking-[-0.02em] text-ink-primary">
                        VinBet
                    </h1>
                </div>

                <nav
                    className="flex gap-2 bg-page p-1 rounded-[10px] border border-line"
                    aria-label="Điều hướng chính">
                    <button
                        type="button"
                        className={`inline-flex items-center gap-1.75 px-3.5 py-2 rounded-[7px] text-[13px] font-semibold cursor-pointer transition-all duration-150 ${
                            activeTab === "estimator"
                                ? "bg-volt text-page"
                                : "bg-transparent text-ink-secondary hover:text-ink-primary hover:bg-white/4"
                        }`}
                        onClick={() => setActiveTab("estimator")}>
                        <Calculator size={15} />
                        Ước tính giá trị
                    </button>
                    <button
                        type="button"
                        className={`inline-flex items-center gap-1.75 px-3.5 py-2 rounded-[7px] text-[13px] font-semibold cursor-pointer transition-all duration-150 ${
                            activeTab === "catalog"
                                ? "bg-volt text-page"
                                : "bg-transparent text-ink-secondary hover:text-ink-primary hover:bg-white/4"
                        }`}
                        onClick={() => setActiveTab("catalog")}>
                        <Package size={15} />
                        Kho vật phẩm ({ALL_ITEMS.length})
                    </button>
                </nav>
            </header>

            {activeTab === "catalog" ? (
                <ItemCatalog />
            ) : (
                <main className="grid grid-cols-1 min-[1041px]:grid-cols-[minmax(360px,460px)_1fr] gap-5 items-start">
                    <section>
                        <ClueBuilder
                            clues={clues}
                            onAddClue={handleAddClue}
                            onRemoveClue={handleRemoveClue}
                            onClearClues={handleClearClues}
                        />

                        <KnownItemsBuilder
                            knownItems={knownItems}
                            onAddKnownItem={handleAddKnownItem}
                            onRemoveKnownItem={handleRemoveKnownItem}
                            onClearKnownItems={handleClearKnownItems}
                        />

                        <div className="bg-panel border border-line rounded-[14px] p-4.5 mt-4">
                            <div className="flex items-center justify-between gap-2.5 mb-3.5">
                                <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-ink-primary m-0">
                                    <SlidersHorizontal size={16} className="text-volt" />
                                    Cấu hình hòm đồ
                                </h2>
                            </div>

                            <div className="grid grid-cols-1 min-[541px]:grid-cols-2 gap-2.5">
                                <div>
                                    <label
                                        className="block text-xs font-semibold text-ink-secondary mb-1.5"
                                        htmlFor="min-area-input">
                                        Số ô chiếm dụng tối thiểu
                                    </label>
                                    <input
                                        id="min-area-input"
                                        type="number"
                                        min={1}
                                        max={120}
                                        className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-3 py-2.25 text-[13.5px] outline-none transition-[border-color,box-shadow] duration-150 focus:border-volt focus:shadow-[0_0_0_2px_var(--color-volt-dim)] font-mono tabular-nums"
                                        value={options.minArea}
                                        onChange={(e) =>
                                            setOptions((o) => ({
                                                ...o,
                                                minArea: Math.max(
                                                    1,
                                                    Math.min(120, Number(e.target.value) || 1),
                                                ),
                                            }))
                                        }
                                    />
                                </div>

                                <div>
                                    <label
                                        className="block text-xs font-semibold text-ink-secondary mb-1.5"
                                        htmlFor="max-area-input">
                                        Số ô chiếm dụng tối đa
                                    </label>
                                    <input
                                        id="max-area-input"
                                        type="number"
                                        min={1}
                                        max={120}
                                        className="w-full bg-card text-ink-primary border border-line rounded-[9px] px-3 py-2.25 text-[13.5px] outline-none transition-[border-color,box-shadow] duration-150 focus:border-volt focus:shadow-[0_0_0_2px_var(--color-volt-dim)] font-mono tabular-nums"
                                        value={options.maxArea}
                                        onChange={(e) =>
                                            setOptions((o) => ({
                                                ...o,
                                                maxArea: Math.max(
                                                    1,
                                                    Math.min(120, Number(e.target.value) || 120),
                                                ),
                                            }))
                                        }
                                    />
                                </div>
                            </div>
                        </div>
                    </section>

                    <section>
                        <div
                            className={`relative overflow-hidden bg-linear-to-br from-[#161923] to-[#11131a] border rounded-[14px] p-5 ${
                                res?.feasible
                                    ? isExactPoint
                                        ? "border-volt-border shadow-[0_0_28px_rgba(210,255,0,0.08)]"
                                        : "border-line-strong"
                                    : res
                                      ? "border-red-400/45"
                                      : "border-line-strong"
                            }`}>
                            <div className="flex items-center justify-between gap-2.5 mb-3 flex-wrap">
                                <div>
                                    {solveState.loading ? (
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-dim text-cyan border border-cyan-400/35">
                                            <span className="w-3.5 h-3.5 border-2 border-volt/30 border-t-volt rounded-full animate-spin" />
                                            Đang tính toán tối ưu...
                                        </span>
                                    ) : solveState.error ? (
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-danger-bg text-danger border border-red-400/40">
                                            <AlertTriangle size={14} />
                                            {res?.timedOut
                                                ? "HẾT THỜI GIAN TÍNH TOÁN"
                                                : "KHÔNG CÓ NGHIỆM HỢP LỆ"}
                                        </span>
                                    ) : res?.empty ? (
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-dim text-cyan border border-cyan-400/35">
                                            CHƯA CÓ DỮ KIỆN
                                        </span>
                                    ) : res?.feasible ? (
                                        isExactPoint ? (
                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-volt text-page">
                                                <CheckCircle2 size={14} />
                                                CHÍNH XÁC 100%
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-dim text-cyan border border-cyan-400/35">
                                                <TrendingUp size={14} />
                                                KHOẢNG GIÁ TRỊ KHẢ THI
                                            </span>
                                        )
                                    ) : (
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-danger-bg text-danger border border-red-400/40">
                                            <AlertTriangle size={14} />
                                            {res?.timedOut
                                                ? "HẾT THỜI GIAN TÍNH TOÁN"
                                                : "KHÔNG CÓ NGHIỆM HỢP LỆ"}
                                        </span>
                                    )}
                                </div>

                                {solveState.elapsedMs !== null && !solveState.loading && (
                                    <span className="font-mono tabular-nums text-xs text-ink-muted">
                                        MILP • {solveState.elapsedMs} ms
                                    </span>
                                )}
                            </div>

                            {solveState.error ? (
                                <p className="text-danger m-0">{solveState.error}</p>
                            ) : res?.empty ? (
                                <p className="mt-1.5 mb-0 text-ink-secondary">
                                    Chưa có gợi ý hoặc vật phẩm nào. Hãy thêm gợi ý hòm đồ hoặc vật
                                    phẩm đã biết ở cột bên trái để tính khoảng giá trị.
                                </p>
                            ) : res?.feasible ? (
                                <>
                                    <div className="flex flex-wrap items-baseline gap-3 mt-1.5 mb-3.5">
                                        {isExactPoint ? (
                                            <span className="font-mono tabular-nums text-[clamp(24px,3vw,34px)] font-bold tracking-[-0.02em] text-volt">
                                                {formatCoin(res.minValue)}
                                            </span>
                                        ) : (
                                            <>
                                                <span className="font-mono tabular-nums text-[clamp(24px,3vw,34px)] font-bold tracking-[-0.02em] text-ink-primary">
                                                    {formatCoin(res.minValue)}
                                                </span>
                                                <span className="text-[20px] text-ink-muted">
                                                    —
                                                </span>
                                                <span className="font-mono tabular-nums text-[clamp(24px,3vw,34px)] font-bold tracking-[-0.02em] text-ink-primary">
                                                    {formatCoin(res.maxValue)}
                                                </span>
                                            </>
                                        )}
                                        <span className="text-[13px] text-ink-secondary font-semibold">
                                            Xu
                                        </span>
                                    </div>

                                    {!res.isExact && (
                                        <p className="text-amber-200 text-[12.5px] mt-0 mb-2.5">
                                            Lưu ý: một số nhánh vượt quá giới hạn thời gian nên đây
                                            là cận tốt nhất tìm được.
                                        </p>
                                    )}

                                    <div className="grid grid-cols-[repeat(auto-fit,minmax(145px,1fr))] gap-2.5 mt-3.5">
                                        <div className="bg-page/55 border border-line rounded-[10px] px-3 py-2.5">
                                            <div className="text-[11.5px] text-ink-muted mb-0.75">
                                                Điểm giữa (Trung bình)
                                            </div>
                                            <div className="font-mono tabular-nums text-sm font-bold text-ink-primary">
                                                {formatCoin(midpoint)}
                                            </div>
                                        </div>
                                        <div className="bg-page/55 border border-line rounded-[10px] px-3 py-2.5">
                                            <div className="text-[11.5px] text-ink-muted mb-0.75">
                                                Biên độ dao động
                                            </div>
                                            <div className="font-mono tabular-nums text-sm font-bold text-ink-primary">
                                                {formatCoin(spread)}
                                            </div>
                                        </div>
                                        <div className="bg-page/55 border border-line rounded-[10px] px-3 py-2.5">
                                            <div className="text-[11.5px] text-ink-muted mb-0.75">
                                                Số ô (Min / Max)
                                            </div>
                                            <div className="font-mono tabular-nums text-sm font-bold text-ink-primary">
                                                {res.minArea ?? res.minSolution.totalArea} /{" "}
                                                {res.maxArea ?? res.maxSolution.totalArea} ô
                                            </div>
                                        </div>
                                        <div className="bg-page/55 border border-line rounded-[10px] px-3 py-2.5">
                                            <div className="text-[11.5px] text-ink-muted mb-0.75">
                                                Số món (Min / Max)
                                            </div>
                                            <div className="font-mono tabular-nums text-sm font-bold text-ink-primary">
                                                {res.minItems ?? res.minSolution.totalItems} /{" "}
                                                {res.maxItems ?? res.maxSolution.totalItems}
                                                {res.isItemRangeExact === false ? "+" : ""} món
                                            </div>
                                        </div>
                                    </div>
                                </>
                            ) : res ? (
                                <p className="mt-1.5 mb-0 text-ink-secondary">{res.reason}</p>
                            ) : null}
                        </div>

                        {res?.feasible && res.scenarios.length > 1 && (
                            <div className="bg-panel border border-line rounded-[14px] p-4.5 mt-4">
                                <div className="flex items-center justify-between gap-2.5 mb-3.5">
                                    <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-ink-primary m-0">
                                        <Layers size={16} className="text-volt" />
                                        Phân tích theo Phẩm chất cao nhất có thể có
                                    </h2>
                                </div>
                                <table className="w-full border-collapse text-[13px]">
                                    <thead>
                                        <tr>
                                            <th className="px-2.5 py-2.25 border-b border-line text-left text-[11.5px] font-semibold text-ink-muted uppercase">
                                                Nếu cao nhất là
                                            </th>
                                            <th className="px-2.5 py-2.25 border-b border-line text-left text-[11.5px] font-semibold text-ink-muted uppercase">
                                                Trạng thái
                                            </th>
                                            <th className="px-2.5 py-2.25 border-b border-line text-left text-[11.5px] font-semibold text-ink-muted uppercase">
                                                Giá trị tối thiểu
                                            </th>
                                            <th className="px-2.5 py-2.25 border-b border-line text-left text-[11.5px] font-semibold text-ink-muted uppercase">
                                                Giá trị tối đa
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {res.scenarios.map((sc) => (
                                            <tr key={sc.qMax} className="group">
                                                <td className="px-2.5 py-2.25 border-b border-line group-last:border-b-0">
                                                    <QualityBadge quality={sc.qMax} />
                                                </td>
                                                <td className="px-2.5 py-2.25 border-b border-line group-last:border-b-0">
                                                    {sc.feasible ? (
                                                        <span className="text-q-c font-semibold">
                                                            Khả thi
                                                        </span>
                                                    ) : (
                                                        <span className="text-ink-muted">
                                                            Loại trừ
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-2.5 py-2.25 border-b border-line group-last:border-b-0 font-mono tabular-nums">
                                                    {sc.feasible ? formatCoin(sc.minValue) : "—"}
                                                </td>
                                                <td className="px-2.5 py-2.25 border-b border-line group-last:border-b-0 font-mono tabular-nums">
                                                    {sc.feasible ? formatCoin(sc.maxValue) : "—"}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {res?.feasible && !res.empty && (
                            <div className="mt-4">
                                <PriceOptionsPanel
                                    priceOptions={res.priceOptions}
                                    priceOptionsComplete={res.priceOptionsComplete}
                                    minValue={res.minValue}
                                    maxValue={res.maxValue}
                                />
                            </div>
                        )}
                    </section>
                </main>
            )}
        </div>
    );
}
