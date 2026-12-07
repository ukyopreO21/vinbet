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
import "./App.css";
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

    const handleAddClue = (clue) => {
        setClues((prev) => [...prev, clue]);
    };

    const handleRemoveClue = (id) => {
        setClues((prev) => prev.filter((c) => c.id !== id));
    };

    const handleClearClues = () => {
        setClues([]);
    };

    const handleAddKnownItem = (item) => {
        setKnownItems((prev) => [...prev, item]);
    };

    const handleRemoveKnownItem = (id) => {
        setKnownItems((prev) => prev.filter((it) => it.id !== id));
    };

    const handleClearKnownItems = () => {
        setKnownItems([]);
    };

    const res = solveState.result;
    const isExactPoint = Boolean(res?.feasible && res?.isPointExact);
    const spread = res?.feasible ? res.maxValue - res.minValue : 0;
    const midpoint = res?.feasible ? Math.round((res.minValue + res.maxValue) / 2) : 0;

    return (
        <div className="app-shell">
            <header className="topbar">
                <div className="brand">
                    {/* <div className="brand-mark">ZZZ</div>
          <div> */}
                    <h1>VinBet</h1>
                    {/* <p>
              Lưới <span className="mono">12×10 = 120</span> ô • Diện tích khả dụng{' '}
              <span className="mono">
                {options.minArea}–{options.maxArea}
              </span>{' '}
              ô • <span className="mono">{ALL_ITEMS.length}</span> vật phẩm từ{' '}
              <code>bet.json</code>
            </p>
          </div>*/}
                </div>

                <nav className="nav-tabs" aria-label="Điều hướng chính">
                    <button
                        type="button"
                        className={`nav-tab ${activeTab === "estimator" ? "active" : ""}`}
                        onClick={() => setActiveTab("estimator")}>
                        <Calculator size={15} />
                        Ước tính giá trị
                    </button>
                    <button
                        type="button"
                        className={`nav-tab ${activeTab === "catalog" ? "active" : ""}`}
                        onClick={() => setActiveTab("catalog")}>
                        <Package size={15} />
                        Kho vật phẩm ({ALL_ITEMS.length})
                    </button>
                </nav>
            </header>

            {activeTab === "catalog" ? (
                <ItemCatalog />
            ) : (
                <main className="workspace-grid">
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

                        <div className="panel">
                            <div className="panel-header">
                                <h2 className="panel-title">
                                    <SlidersHorizontal size={16} />
                                    Cấu hình hòm đồ
                                </h2>
                            </div>

                            <div className="settings-grid">
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label" htmlFor="min-area-input">
                                        Số ô chiếm dụng tối thiểu
                                    </label>
                                    <input
                                        id="min-area-input"
                                        type="number"
                                        min={1}
                                        max={120}
                                        className="text-input mono"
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

                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label className="form-label" htmlFor="max-area-input">
                                        Số ô chiếm dụng tối đa
                                    </label>
                                    <input
                                        id="max-area-input"
                                        type="number"
                                        min={1}
                                        max={120}
                                        className="text-input mono"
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
                            className={`result-hero ${
                                res?.feasible
                                    ? isExactPoint
                                        ? "exact"
                                        : ""
                                    : res
                                      ? "infeasible"
                                      : ""
                            }`}>
                            <div className="result-status-row">
                                <div>
                                    {solveState.loading ? (
                                        <span className="status-pill range">
                                            <span className="spinner" />
                                            Đang tính toán tối ưu...
                                        </span>
                                    ) : solveState.error ? (
                                        <span className="status-pill infeasible">
                                            <AlertTriangle size={14} />
                                            Lỗi bộ giải
                                        </span>
                                    ) : res?.empty ? (
                                        <span className="status-pill range">
                                            CHƯA CÓ DỮ KIỆN
                                        </span>
                                    ) : res?.feasible ? (
                                        isExactPoint ? (
                                            <span className="status-pill exact">
                                                <CheckCircle2 size={14} />
                                                CHÍNH XÁC 100%
                                            </span>
                                        ) : (
                                            <span className="status-pill range">
                                                <TrendingUp size={14} />
                                                KHOẢNG GIÁ TRỊ KHẢ THI
                                            </span>
                                        )
                                    ) : (
                                        <span className="status-pill infeasible">
                                            <AlertTriangle size={14} />
                                            KHÔNG CÓ NGHIỆM HỢP LỆ
                                        </span>
                                    )}
                                </div>

                                {solveState.elapsedMs !== null && !solveState.loading && (
                                    <span
                                        className="mono"
                                        style={{ fontSize: 12, color: "var(--text-muted)" }}>
                                        MILP • {solveState.elapsedMs} ms
                                    </span>
                                )}
                            </div>

                            {solveState.error ? (
                                <p style={{ color: "var(--danger)", margin: 0 }}>
                                    {solveState.error}
                                </p>
                            ) : res?.empty ? (
                                <p style={{ margin: "6px 0 0", color: "var(--text-secondary)" }}>
                                    Chưa có gợi ý hoặc vật phẩm nào. Hãy thêm gợi ý hòm đồ hoặc vật
                                    phẩm đã biết ở cột bên trái để tính khoảng giá trị.
                                </p>
                            ) : res?.feasible ? (
                                <>
                                    <div className="value-display">
                                        {isExactPoint ? (
                                            <span className="value-big">
                                                {formatCoin(res.minValue)}
                                            </span>
                                        ) : (
                                            <>
                                                <span className="value-big">
                                                    {formatCoin(res.minValue)}
                                                </span>
                                                <span className="value-sep">—</span>
                                                <span className="value-big">
                                                    {formatCoin(res.maxValue)}
                                                </span>
                                            </>
                                        )}
                                        <span className="value-unit">Xu</span>
                                    </div>

                                    {!res.isExact && (
                                        <p
                                            style={{
                                                color: "#fde68a",
                                                fontSize: 12.5,
                                                margin: "0 0 10px",
                                            }}>
                                            Lưu ý: một số nhánh vượt quá giới hạn thời gian nên đây
                                            là cận tốt nhất tìm được.
                                        </p>
                                    )}

                                    <div className="metrics-strip">
                                        <div className="metric-box">
                                            <div className="metric-box-label">
                                                Điểm giữa (Trung bình)
                                            </div>
                                            <div className="metric-box-val">
                                                {formatCoin(midpoint)}
                                            </div>
                                        </div>
                                        <div className="metric-box">
                                            <div className="metric-box-label">Biên độ dao động</div>
                                            <div className="metric-box-val">
                                                {formatCoin(spread)}
                                            </div>
                                        </div>
                                        <div className="metric-box">
                                            <div className="metric-box-label">Số ô (Min / Max)</div>
                                            <div className="metric-box-val">
                                                {res.minSolution.totalArea} /{" "}
                                                {res.maxSolution.totalArea} ô
                                            </div>
                                        </div>
                                        <div className="metric-box">
                                            <div className="metric-box-label">
                                                Số món (Min / Max)
                                            </div>
                                            <div className="metric-box-val">
                                                {res.minSolution.totalItems} /{" "}
                                                {res.maxSolution.totalItems} món
                                            </div>
                                        </div>
                                    </div>
                                </>
                            ) : res ? (
                                <p style={{ margin: "6px 0 0", color: "var(--text-secondary)" }}>
                                    {res.reason}
                                </p>
                            ) : null}
                        </div>

                        {res?.feasible && res.scenarios.length > 1 && (
                            <div className="panel" style={{ marginTop: 16 }}>
                                <div className="panel-header">
                                    <h2 className="panel-title">
                                        <Layers size={16} />
                                        Phân tích theo Phẩm chất cao nhất có thể có
                                    </h2>
                                </div>
                                <table className="scenario-table">
                                    <thead>
                                        <tr>
                                            <th>Nếu cao nhất là</th>
                                            <th>Trạng thái</th>
                                            <th>Giá trị tối thiểu</th>
                                            <th>Giá trị tối đa</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {res.scenarios.map((sc) => (
                                            <tr key={sc.qMax}>
                                                <td>
                                                    <QualityBadge quality={sc.qMax} />
                                                </td>
                                                <td>
                                                    {sc.feasible ? (
                                                        <span
                                                            style={{
                                                                color: "var(--q-c)",
                                                                fontWeight: 600,
                                                            }}>
                                                            Khả thi
                                                        </span>
                                                    ) : (
                                                        <span
                                                            style={{ color: "var(--text-muted)" }}>
                                                            Loại trừ
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="mono">
                                                    {sc.feasible ? formatCoin(sc.minValue) : "—"}
                                                </td>
                                                <td className="mono">
                                                    {sc.feasible ? formatCoin(sc.maxValue) : "—"}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {res?.feasible && !res.empty && (
                            <div style={{ marginTop: 16 }}>
                                <PriceOptionsPanel
                                    priceOptions={res.priceOptions}
                                    priceOptionsComplete={res.priceOptionsComplete}
                                    minValue={res.minValue}
                                    maxValue={res.maxValue}
                                    comboStats={res.comboStats}
                                />
                            </div>
                        )}
                    </section>
                </main>
            )}
        </div>
    );
}
