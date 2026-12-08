import {
    DEFAULT_MAX_OCCUPIED_CELLS,
    DEFAULT_MIN_OCCUPIED_CELLS,
    QUALITIES,
    QUALITY_RANK,
} from "../data/items.js";

const AVG_ROUND_TOL = 0.005001; // Rounded to 2 decimal places: |true_avg - M| <= 0.005
const MAX_PRICE_OPTIONS = 40;

function gcd(a, b) {
    let x = Math.abs(Math.round(a));
    let y = Math.abs(Math.round(b));
    while (y !== 0) {
        const t = y;
        y = x % y;
        x = t;
    }
    return x || 1;
}

function aggregateKnownItems(knownItems = []) {
    const map = new Map();
    for (const item of knownItems) {
        const cnt = Math.max(0, Math.floor(Number(item.count) || 0));
        if (cnt <= 0) continue;
        const isExact = item.mode === "exact" && item.value !== undefined && item.value !== null;
        const q = item.quality || null;
        const c = item.category || null;
        const s = item.silhouette || null;
        if (!isExact && !q && !c && !s) continue;

        const val = isExact ? Number(item.value) : null;
        const key = isExact
            ? `exact|${q}|${c}|${s}|${val}`
            : `partial|${q || "*"}|${c || "*"}|${s || "*"}`;
        const existing = map.get(key);
        if (existing) {
            existing.count += cnt;
        } else {
            map.set(key, {
                mode: isExact ? "exact" : "partial",
                quality: q,
                category: c,
                silhouette: s,
                value: val,
                count: cnt,
            });
        }
    }
    return Array.from(map.values());
}

/**
 * Merge variables that are indistinguishable under the active clues, knownItems, and qMax
 * to eliminate branch-and-bound symmetry in HiGHS.
 */
function compressActiveVars(activeVars, clues, knownGroups, qMax) {
    const referencedCategories = new Set();
    const referencedQualities = new Set();

    if (qMax !== null) referencedQualities.add(qMax);

    for (const c of clues) {
        if (c.category !== undefined) referencedCategories.add(c.category);
        if (c.quality !== undefined) referencedQualities.add(c.quality);
    }
    for (const k of knownGroups) {
        if (k.category !== null) referencedCategories.add(k.category);
        if (k.quality !== null) referencedQualities.add(k.quality);
    }
    const usesSilhouette = knownGroups.some((k) => k.silhouette !== null);

    const map = new Map();
    const repIndices = [];

    for (let i = 0; i < activeVars.length; i++) {
        const v = activeVars[i];
        const qualKey = referencedQualities.has(v.quality) ? v.quality : "*";
        const catKey = referencedCategories.has(v.category) ? v.category : "*";
        const silKey = usesSilhouette ? v.silhouette : "*";
        const key = `${qualKey}|${catKey}|${silKey}|${v.area}|${v.value}`;
        if (!map.has(key)) {
            map.set(key, v);
            repIndices.push(i);
        }
    }

    return {
        compVars: Array.from(map.values()),
        repIndices,
        fullLength: activeVars.length,
    };
}

function isPreCheckFeasible(activeVars, clues, knownGroups, qMax, options) {
    if (qMax !== null) {
        const qMaxRank = QUALITY_RANK[qMax];
        for (const k of knownGroups) {
            if (k.quality && QUALITY_RANK[k.quality] > qMaxRank) {
                return false;
            }
        }
        for (const clue of clues) {
            if (clue.type === "highest_quality" && clue.quality !== qMax) {
                return false;
            }
            if (
                (clue.type === "count_by_quality" &&
                    QUALITY_RANK[clue.quality] > qMaxRank &&
                    clue.count > 0) ||
                (clue.type === "total_value_by_quality" &&
                    QUALITY_RANK[clue.quality] > qMaxRank &&
                    clue.value > 0) ||
                (clue.type === "total_area_by_quality" &&
                    QUALITY_RANK[clue.quality] > qMaxRank &&
                    clue.areaValue > 0) ||
                (clue.type === "avg_value_per_item_by_quality" &&
                    QUALITY_RANK[clue.quality] > qMaxRank)
            ) {
                return false;
            }
            if (clue.type === "total_area_highest_quality") {
                if (clue.areaValue <= 0) return false;
                if (!activeVars.some((v) => v.quality === qMax)) return false;
            }
            if (clue.type === "single_item_area_highest_quality") {
                if (!activeVars.some((v) => v.quality === qMax && v.area === clue.area)) {
                    return false;
                }
            }
        }
    }
    if (options.minArea > options.maxArea) return false;
    return true;
}

function computeTightUpperBounds(activeVars, clues, qMax, effectiveMaxArea, extra) {
    const n = activeVars.length;
    const ubs = new Float64Array(n);

    for (let i = 0; i < n; i++) {
        const v = activeVars[i];
        let ub = Math.floor(effectiveMaxArea / v.area);
        if (v.area === 9) ub = Math.min(ub, 12);
        if (extra.maxTotalValue !== undefined && v.value > 0) {
            ub = Math.min(ub, Math.floor(extra.maxTotalValue / v.value));
        }

        for (const clue of clues) {
            switch (clue.type) {
                case "total_count_crate":
                    ub = Math.min(ub, clue.count);
                    break;
                case "count_by_quality":
                    if (v.quality === clue.quality) ub = Math.min(ub, clue.count);
                    break;
                case "count_by_category":
                    if (v.category === clue.category) ub = Math.min(ub, clue.count);
                    break;
                case "count_by_area":
                    if (v.area === clue.area) ub = Math.min(ub, clue.count);
                    break;
                case "total_value_by_quality":
                    if (v.quality === clue.quality && v.value > 0) {
                        ub = Math.min(ub, Math.floor(clue.value / v.value));
                    }
                    break;
                case "total_value_by_category":
                    if (v.category === clue.category && v.value > 0) {
                        ub = Math.min(ub, Math.floor(clue.value / v.value));
                    }
                    break;
                case "total_value_by_area":
                    if (v.area === clue.area && v.value > 0) {
                        ub = Math.min(ub, Math.floor(clue.value / v.value));
                    }
                    break;
                case "total_area_by_quality":
                    if (v.quality === clue.quality) {
                        ub = Math.min(ub, Math.floor(clue.areaValue / v.area));
                    }
                    break;
                case "total_area_by_category":
                    if (v.category === clue.category) {
                        ub = Math.min(ub, Math.floor(clue.areaValue / v.area));
                    }
                    break;
                case "total_area_highest_quality":
                    if (qMax !== null && v.quality === qMax) {
                        ub = Math.min(ub, Math.floor(clue.areaValue / v.area));
                    }
                    break;
                default:
                    break;
            }
        }

        ubs[i] = Math.max(0, ub);
    }

    return ubs;
}

function findValidAverageCounts(maxN, groupGcd, avgValue) {
    const validNs = [];
    for (let n = 1; n <= maxN; n++) {
        const kMin = Math.ceil(((avgValue - AVG_ROUND_TOL) * n) / groupGcd - 1e-9);
        const kMax = Math.floor(((avgValue + AVG_ROUND_TOL) * n) / groupGcd + 1e-9);
        if (kMin <= kMax && kMax >= 0) {
            validNs.push(n);
        }
    }
    return validNs;
}

function populateBaseModel(
    model,
    highs,
    activeVars,
    clues,
    knownGroups,
    qMax,
    options,
    extra = {},
) {
    const { minArea, maxArea } = options;
    const n = activeVars.length;
    if (n === 0) return { structurallyInfeasible: true, ubs: [], valueGcd: 1 };

    let valueGcd = 0;
    for (let i = 0; i < n; i++) {
        valueGcd = gcd(valueGcd, activeVars[i].value);
    }
    valueGcd = Math.max(1, valueGcd);

    const isCoinObjective = !extra.unitCost && !extra.areaCost;

    model.options.set({
        output_flag: false,
        presolve: "on",
        mip_rel_gap: isCoinObjective ? 1e-6 : 0,
        mip_abs_gap: 0.5,
        time_limit: extra.timeLimit ?? 2.5,
    });

    const effectiveMaxArea = extra.fixedArea ?? maxArea;
    const lbs = new Float64Array(n);
    const ubs = computeTightUpperBounds(activeVars, clues, qMax, effectiveMaxArea, extra);
    const costs = new Float64Array(n);
    const integrality = new Int32Array(n).fill(highs.constants.variableType.integer);

    for (let i = 0; i < n; i++) {
        lbs[i] = 0;
        costs[i] = extra.unitCost
            ? 1
            : extra.areaCost
              ? activeVars[i].area
              : activeVars[i].value / valueGcd;
    }

    model.addVars(lbs, ubs);
    model.changeColsIntegrality({ kind: "range", from: 0, to: n - 1 }, integrality);
    model.changeColsCost({ kind: "range", from: 0, to: n - 1 }, costs);
    if (extra.sense !== undefined) {
        model.changeObjectiveSense(extra.sense);
    }

    let totalCols = n;
    let structurallyInfeasible = false;

    const addRowChecked = (lb, ub, coeffFn) => {
        if (structurallyInfeasible) return;
        const indices = [];
        const values = [];
        for (let i = 0; i < n; i++) {
            if (ubs[i] === 0) continue;
            const c = coeffFn(activeVars[i]);
            if (c !== 0) {
                indices.push(i);
                values.push(c);
            }
        }
        if (indices.length === 0) {
            if (lb > 1e-9 || ub < -1e-9) {
                structurallyInfeasible = true;
            }
            return;
        }
        model.addRow(lb, ub, {
            indices: new Int32Array(indices),
            values: new Float64Array(values),
        });
    };

    const addExactValueConstraint = (targetCoins, predFn) => {
        if (structurallyInfeasible) return;
        if (targetCoins % valueGcd !== 0) {
            structurallyInfeasible = true;
            return;
        }
        const targetUnits = targetCoins / valueGcd;
        addRowChecked(targetUnits, targetUnits, (v) => (predFn(v) ? v.value / valueGcd : 0));
    };

    if (extra.fixedArea !== undefined) {
        addRowChecked(extra.fixedArea, extra.fixedArea, (v) => v.area);
    } else {
        addRowChecked(minArea, maxArea, (v) => v.area);
    }

    addRowChecked(0, 12, (v) => (v.area === 9 ? 1 : 0));

    if (qMax !== null) {
        addRowChecked(1, highs.infinity, (v) => (v.quality === qMax ? 1 : 0));
    }

    const addAverageConstraints = (predFn, avgValue) => {
        if (structurallyInfeasible) return;

        const countIndices = [];
        const countValues = [];
        const valIndices = [];
        const valValues = [];
        let maxGroupItems = 0;
        let maxGroupValUnits = 0;
        let groupGcd = 0;

        for (let i = 0; i < n; i++) {
            if (ubs[i] === 0) continue;
            const v = activeVars[i];
            if (predFn(v)) {
                countIndices.push(i);
                countValues.push(1);
                valIndices.push(i);
                valValues.push(v.value / valueGcd);
                maxGroupItems += ubs[i];
                maxGroupValUnits += ubs[i] * (v.value / valueGcd);
                groupGcd = gcd(groupGcd, v.value);
            }
        }

        if (countIndices.length === 0 || maxGroupItems < 1) {
            structurallyInfeasible = true;
            return;
        }

        const cappedItems = Math.min(effectiveMaxArea, maxGroupItems);
        const validNs = findValidAverageCounts(cappedItems, Math.max(1, groupGcd), avgValue);

        if (validNs.length === 0) {
            structurallyInfeasible = true;
            return;
        }

        const countLb = validNs[0];
        const countUb = validNs[validNs.length - 1];
        const countCol = totalCols;
        const valCol = totalCols + 1;
        totalCols += 2;

        model.addVars(
            new Float64Array([countLb, 0]),
            new Float64Array([countUb, maxGroupValUnits]),
        );
        model.changeColsIntegrality(
            { kind: "range", from: countCol, to: valCol },
            new Int32Array([
                highs.constants.variableType.integer,
                highs.constants.variableType.integer,
            ]),
        );

        if (validNs.length >= 2) {
            const step = validNs[1] - validNs[0];
            const isArithmeticProg =
                step > 1 && validNs.every((val, idx) => val === validNs[0] + idx * step);
            if (isArithmeticProg) {
                const stepCol = totalCols;
                totalCols += 1;
                model.addVars(new Float64Array([0]), new Float64Array([validNs.length - 1]));
                model.changeColsIntegrality(
                    { kind: "range", from: stepCol, to: stepCol },
                    new Int32Array([highs.constants.variableType.integer]),
                );
                model.addRow(validNs[0], validNs[0], {
                    indices: new Int32Array([countCol, stepCol]),
                    values: new Float64Array([1, -step]),
                });
            }
        }

        countIndices.push(countCol);
        countValues.push(-1);
        model.addRow(0, 0, {
            indices: new Int32Array(countIndices),
            values: new Float64Array(countValues),
        });

        valIndices.push(valCol);
        valValues.push(-1);
        model.addRow(0, 0, {
            indices: new Int32Array(valIndices),
            values: new Float64Array(valValues),
        });

        model.addRow(-highs.infinity, 0, {
            indices: new Int32Array([valCol, countCol]),
            values: new Float64Array([valueGcd, -(avgValue + AVG_ROUND_TOL)]),
        });

        model.addRow(0, highs.infinity, {
            indices: new Int32Array([valCol, countCol]),
            values: new Float64Array([valueGcd, -(avgValue - AVG_ROUND_TOL)]),
        });
    };

    for (const clue of clues) {
        switch (clue.type) {
            case "highest_quality":
                addRowChecked(1, highs.infinity, (v) => (v.quality === clue.quality ? 1 : 0));
                break;
            case "total_count_crate":
                addRowChecked(clue.count, clue.count, () => 1);
                break;
            case "count_by_quality":
                addRowChecked(clue.count, clue.count, (v) => (v.quality === clue.quality ? 1 : 0));
                break;
            case "count_by_category":
                addRowChecked(clue.count, clue.count, (v) =>
                    v.category === clue.category ? 1 : 0,
                );
                break;
            case "count_by_area":
                addRowChecked(clue.count, clue.count, (v) => (v.area === clue.area ? 1 : 0));
                break;
            case "total_value_by_quality":
                addExactValueConstraint(clue.value, (v) => v.quality === clue.quality);
                break;
            case "total_value_by_category":
                addExactValueConstraint(clue.value, (v) => v.category === clue.category);
                break;
            case "total_value_by_area":
                addExactValueConstraint(clue.value, (v) => v.area === clue.area);
                break;
            case "total_area_by_quality":
                addRowChecked(clue.areaValue, clue.areaValue, (v) =>
                    v.quality === clue.quality ? v.area : 0,
                );
                break;
            case "total_area_by_category":
                addRowChecked(clue.areaValue, clue.areaValue, (v) =>
                    v.category === clue.category ? v.area : 0,
                );
                break;
            case "total_area_highest_quality":
                addRowChecked(clue.areaValue, clue.areaValue, (v) =>
                    v.quality === qMax ? v.area : 0,
                );
                break;
            case "avg_value_per_item_by_quality":
                addAverageConstraints((v) => v.quality === clue.quality, clue.avgValue);
                break;
            case "avg_value_per_item_by_category":
                addAverageConstraints((v) => v.category === clue.category, clue.avgValue);
                break;
            case "avg_value_per_cell_crate":
                if (!extra.skipAvgCellClues) {
                    addRowChecked(
                        -highs.infinity,
                        0,
                        (v) => v.value - (clue.avgValue + AVG_ROUND_TOL) * v.area,
                    );
                    addRowChecked(
                        0,
                        highs.infinity,
                        (v) => v.value - (clue.avgValue - AVG_ROUND_TOL) * v.area,
                    );
                }
                break;
            case "single_item_area_highest_quality":
                addRowChecked(1, highs.infinity, (v) =>
                    v.quality === qMax && v.area === clue.area ? 1 : 0,
                );
                break;
            case "avg_value_per_item_by_area":
                addAverageConstraints((v) => v.area === clue.area, clue.avgValue);
                break;
            default:
                break;
        }
    }

    for (const k of knownGroups) {
        addRowChecked(k.count, highs.infinity, (v) => {
            if (k.quality && v.quality !== k.quality) return 0;
            if (k.category && v.category !== k.category) return 0;
            if (k.silhouette && v.silhouette !== k.silhouette) return 0;
            if (k.mode === "exact" && v.value !== k.value) return 0;
            return 1;
        });
    }

    if (extra.minTotalValue !== undefined || extra.maxTotalValue !== undefined) {
        const lb =
            extra.minTotalValue !== undefined
                ? Math.ceil(extra.minTotalValue / valueGcd)
                : -highs.infinity;
        const ub =
            extra.maxTotalValue !== undefined
                ? Math.floor(extra.maxTotalValue / valueGcd)
                : highs.infinity;
        if (lb > ub) {
            structurallyInfeasible = true;
        } else {
            addRowChecked(lb, ub, (v) => v.value / valueGcd);
        }
    }

    return { structurallyInfeasible, ubs, valueGcd };
}

function solveSingleDirection(
    highs,
    activeVars,
    clues,
    knownGroups,
    qMax,
    sense,
    options,
    extra = {},
) {
    if (!isPreCheckFeasible(activeVars, clues, knownGroups, qMax, options)) {
        return { status: "infeasible" };
    }

    const { compVars, repIndices, fullLength } = compressActiveVars(
        activeVars,
        clues,
        knownGroups,
        qMax,
    );
    const model = highs.createModel();
    const isCoinObjective = !extra.unitCost && !extra.areaCost;

    try {
        const { structurallyInfeasible, valueGcd } = populateBaseModel(
            model,
            highs,
            compVars,
            clues,
            knownGroups,
            qMax,
            options,
            { ...extra, sense },
        );

        if (structurallyInfeasible) {
            return { status: "infeasible" };
        }

        model.run();
        const modelStatus = model.getModelStatus();
        const ms = highs.constants.modelStatus;

        if (modelStatus === ms.infeasible || modelStatus === ms.unboundedOrInfeasible) {
            return { status: "infeasible" };
        }

        let primalValid = false;
        try {
            primalValid =
                model.info.get("primal_solution_status") ===
                highs.constants.solutionStatus.feasible;
        } catch {
            primalValid = false;
        }

        if (modelStatus !== ms.optimal && !primalValid) {
            if (modelStatus === ms.timeLimit) {
                let dualBound = null;
                if (isCoinObjective) {
                    try {
                        const rawDual = model.info.get("mip_dual_bound");
                        if (Number.isFinite(rawDual) && Math.abs(rawDual) < highs.infinity * 0.5) {
                            dualBound = Math.round(rawDual * valueGcd);
                        }
                    } catch {
                        dualBound = null;
                    }
                }
                return { status: "timelimit_no_primal", modelStatus, dualBound };
            }
            return { status: "error", modelStatus };
        }

        const sol = model.getSolution();
        const counts = new Array(fullLength).fill(0);
        let totalValue = 0;
        let totalArea = 0;
        let totalItems = 0;

        for (let i = 0; i < compVars.length; i++) {
            const c = Math.max(0, Math.round(sol.colValue[i]));
            counts[repIndices[i]] = c;
            if (c > 0) {
                const v = compVars[i];
                totalValue += c * v.value;
                totalArea += c * v.area;
                totalItems += c;
            }
        }

        const isExact = modelStatus === ms.optimal;
        let dualBound = totalValue;
        if (!isExact && isCoinObjective) {
            try {
                dualBound = Math.round(model.info.get("mip_dual_bound") * valueGcd);
            } catch {
                dualBound = totalValue;
            }
        }

        return {
            status: isExact ? "optimal" : "timelimit",
            isExact,
            totalValue,
            dualBound,
            totalArea,
            totalItems,
            counts,
        };
    } finally {
        model.dispose();
    }
}

function deriveQuickLowerBounds(solverItems, clues, knownGroups) {
    const catVal = new Map();
    const qualVal = new Map();
    const areaVal = new Map();
    const catArea = new Map();
    const qualArea = new Map();

    for (const c of clues) {
        if (c.type === "total_value_by_category") {
            catVal.set(c.category, Math.max(catVal.get(c.category) || 0, c.value));
        } else if (c.type === "total_value_by_quality") {
            qualVal.set(c.quality, Math.max(qualVal.get(c.quality) || 0, c.value));
        } else if (c.type === "total_value_by_area") {
            areaVal.set(c.area, Math.max(areaVal.get(c.area) || 0, c.value));
        } else if (c.type === "total_area_by_category") {
            catArea.set(c.category, Math.max(catArea.get(c.category) || 0, c.areaValue));
        } else if (c.type === "total_area_by_quality") {
            qualArea.set(c.quality, Math.max(qualArea.get(c.quality) || 0, c.areaValue));
        }
    }

    let knownMinVal = 0;
    let knownMinArea = 0;
    for (const k of knownGroups) {
        const matches = solverItems.filter((v) => {
            if (k.quality && v.quality !== k.quality) return false;
            if (k.category && v.category !== k.category) return false;
            if (k.silhouette && v.silhouette !== k.silhouette) return false;
            if (k.mode === "exact" && v.value !== k.value) return false;
            return true;
        });
        if (matches.length > 0) {
            knownMinVal += k.count * Math.min(...matches.map((m) => m.value));
            knownMinArea += k.count * Math.min(...matches.map((m) => m.area));
        }
    }

    const sumValues = (m) => Array.from(m.values()).reduce((a, b) => a + b, 0);
    const minRequiredValue = Math.max(
        knownMinVal,
        sumValues(catVal),
        sumValues(qualVal),
        sumValues(areaVal),
    );
    const minRequiredArea = Math.max(knownMinArea, sumValues(catArea), sumValues(qualArea));

    return { minRequiredArea, minRequiredValue };
}

function solveWithAvgCellClues(
    highs,
    solverItems,
    clues,
    knownGroups,
    candidates,
    avgCellClues,
    options,
) {
    let valueGcd = 0;
    for (const v of solverItems) {
        valueGcd = gcd(valueGcd, v.value);
    }
    valueGcd = Math.max(1, valueGcd);

    const { minRequiredArea, minRequiredValue } = deriveQuickLowerBounds(
        solverItems,
        clues,
        knownGroups,
    );
    const startArea = Math.max(options.minArea, minRequiredArea);

    const candidatePairs = [];
    for (let A = startArea; A <= options.maxArea; A++) {
        let vLow = minRequiredValue;
        let vHigh = Infinity;
        for (const c of avgCellClues) {
            vLow = Math.max(vLow, (c.avgValue - AVG_ROUND_TOL) * A - 1e-6);
            vHigh = Math.min(vHigh, (c.avgValue + AVG_ROUND_TOL) * A + 1e-6);
        }
        if (vLow > vHigh) continue;

        const firstVal = Math.ceil(vLow / valueGcd) * valueGcd;
        const lastVal = Math.floor(vHigh / valueGcd) * valueGcd;
        for (let targetVal = firstVal; targetVal <= lastVal; targetVal += valueGcd) {
            candidatePairs.push({ area: A, targetVal });
        }
    }

    if (candidatePairs.length === 0) {
        return {
            feasible: false,
            reason: `Không có tổng số ô nào trong khoảng ${options.minArea}–${options.maxArea} ô cho ra tổng giá trị hợp lệ khớp với giá trị trung bình mỗi ô đã nhập.`,
            scenarios: [],
        };
    }

    candidatePairs.sort((a, b) => a.targetVal - b.targetVal || a.area - b.area);

    const byValue = new Map();
    const feasibleTriples = [];
    const scenarioMap = new Map();
    for (const qMax of candidates) {
        if (qMax !== null) {
            scenarioMap.set(qMax, {
                qMax,
                feasible: false,
                minValue: Infinity,
                maxValue: -Infinity,
                minSolution: null,
                maxSolution: null,
            });
        }
    }

    let anyTimedOut = false;
    let allChecked = true;
    let minItems = Infinity;
    let maxItems = -Infinity;
    let minAreaFound = Infinity;
    let maxAreaFound = -Infinity;
    let itemRangeExact = true;
    const t0 = performance.now();

    for (const { area: A, targetVal } of candidatePairs) {
        if (performance.now() - t0 > 9500) {
            allChecked = false;
            anyTimedOut = true;
            break;
        }

        for (const qMax of candidates) {
            const activeVars =
                qMax === null
                    ? solverItems
                    : solverItems.filter((v) => QUALITY_RANK[v.quality] <= QUALITY_RANK[qMax]);

            // Minimize item count for feasible (A, targetVal, qMax)
            const res = solveSingleDirection(
                highs,
                activeVars,
                clues,
                knownGroups,
                qMax,
                highs.constants.objectiveSense.minimize,
                options,
                {
                    unitCost: true,
                    fixedArea: A,
                    minTotalValue: targetVal,
                    maxTotalValue: targetVal,
                    skipAvgCellClues: true,
                    timeLimit: 3.0,
                },
            );

            if (res.status === "optimal" || res.status === "timelimit") {
                if (res.status !== "optimal") itemRangeExact = false;
                feasibleTriples.push({ area: A, targetVal, qMax });

                minItems = Math.min(minItems, res.totalItems);
                maxItems = Math.max(maxItems, res.totalItems);
                minAreaFound = Math.min(minAreaFound, A);
                maxAreaFound = Math.max(maxAreaFound, A);

                if (!byValue.has(targetVal)) {
                    byValue.set(targetVal, {
                        value: targetVal,
                        areas: [],
                        minSol: res,
                        maxSol: res,
                    });
                }
                const entry = byValue.get(targetVal);
                if (!entry.areas.includes(A)) entry.areas.push(A);
                entry.maxSol = res;

                if (qMax !== null) {
                    const sc = scenarioMap.get(qMax);
                    sc.feasible = true;
                    if (targetVal < sc.minValue) {
                        sc.minValue = targetVal;
                        sc.minSolution = res;
                    }
                    if (targetVal > sc.maxValue) {
                        sc.maxValue = targetVal;
                        sc.maxSolution = res;
                    }
                }
            } else if (res.status === "timelimit_no_primal") {
                anyTimedOut = true;
                allChecked = false;
            }
        }
    }

    const scenarios =
        candidates[0] !== null
            ? candidates.map((qMax) => {
                  const sc = scenarioMap.get(qMax);
                  return sc.feasible ? sc : { qMax, feasible: false };
              })
            : [];

    if (byValue.size === 0) {
        if (anyTimedOut) {
            return {
                feasible: false,
                timedOut: true,
                reason: "Hết thời gian tính toán trước khi tìm được tổ hợp hợp lệ. Hãy bổ sung thêm gợi ý (vd: phân loại, số ô cụ thể) để thu hẹp không gian tìm kiếm.",
                scenarios,
            };
        }
        return {
            feasible: false,
            reason: "Không có tổ hợp vật phẩm nào trong hòm 12×10 thỏa mãn đồng thời tất cả gợi ý.",
            scenarios,
        };
    }

    const sortedEntries = Array.from(byValue.values()).sort((a, b) => a.value - b.value);
    const priceOptions = sortedEntries.map((e) => ({ value: e.value, areas: e.areas }));
    const globalMin = sortedEntries[0].value;
    const globalMax = sortedEntries[sortedEntries.length - 1].value;
    const bestMinSolution = sortedEntries[0].minSol;
    const bestMaxSolution = sortedEntries[sortedEntries.length - 1].maxSol;

    // Also solve maximize item count across feasible triples so the user sees the true [minItems..maxItems] range
    if (!allChecked) itemRangeExact = false;
    feasibleTriples.sort((a, b) => {
        const aBound = a.targetVal === globalMin || a.targetVal === globalMax ? 0 : 1;
        const bBound = b.targetVal === globalMin || b.targetVal === globalMax ? 0 : 1;
        return aBound - bBound || a.targetVal - b.targetVal || a.area - b.area;
    });

    for (const { area: A, targetVal, qMax } of feasibleTriples) {
        if (performance.now() - t0 > 9500) {
            itemRangeExact = false;
            break;
        }
        const activeVars =
            qMax === null
                ? solverItems
                : solverItems.filter((v) => QUALITY_RANK[v.quality] <= QUALITY_RANK[qMax]);

        const maxItemRes = solveSingleDirection(
            highs,
            activeVars,
            clues,
            knownGroups,
            qMax,
            highs.constants.objectiveSense.maximize,
            options,
            {
                unitCost: true,
                fixedArea: A,
                minTotalValue: targetVal,
                maxTotalValue: targetVal,
                skipAvgCellClues: true,
                timeLimit: 1.5,
            },
        );

        if (maxItemRes.status === "optimal" || maxItemRes.status === "timelimit") {
            maxItems = Math.max(maxItems, maxItemRes.totalItems);
            if (maxItemRes.status !== "optimal") itemRangeExact = false;
        } else {
            itemRangeExact = false;
        }
    }

    return {
        feasible: true,
        isExact: allChecked,
        minValue: globalMin,
        maxValue: globalMax,
        isPointExact: globalMin === globalMax && allChecked,
        minArea: minAreaFound,
        maxArea: maxAreaFound,
        minItems,
        maxItems,
        isItemRangeExact: itemRangeExact,
        minSolution: bestMinSolution,
        maxSolution: bestMaxSolution,
        priceOptions,
        priceOptionsComplete: allChecked,
        scenarios,
    };
}

function enumeratePriceOptions(
    highs,
    solverItems,
    clues,
    knownGroups,
    feasibleQMaxList,
    minValue,
    maxValue,
    options,
) {
    if (minValue === maxValue) {
        return {
            priceOptions: [{ value: minValue }],
            priceOptionsComplete: true,
        };
    }

    let valueGcd = 0;
    for (const v of solverItems) {
        valueGcd = gcd(valueGcd, v.value);
    }
    valueGcd = Math.max(1, valueGcd);

    if ((maxValue - minValue) / valueGcd > MAX_PRICE_OPTIONS * 50) {
        return {
            priceOptions: [{ value: minValue }, { value: maxValue }],
            priceOptionsComplete: false,
        };
    }

    const t0 = performance.now();
    const discovered = [minValue];
    let cursor = minValue + valueGcd;
    let complete = false;

    while (discovered.length < MAX_PRICE_OPTIONS && cursor <= maxValue) {
        if (performance.now() - t0 > 900) break;

        let bestNext = Infinity;
        let anyTimedOut = false;

        for (const qMax of feasibleQMaxList) {
            const activeVars =
                qMax === null
                    ? solverItems
                    : solverItems.filter((v) => QUALITY_RANK[v.quality] <= QUALITY_RANK[qMax]);
            const res = solveSingleDirection(
                highs,
                activeVars,
                clues,
                knownGroups,
                qMax,
                highs.constants.objectiveSense.minimize,
                options,
                {
                    minTotalValue: cursor,
                    timeLimit: 0.4,
                },
            );
            if (res.status === "optimal") {
                bestNext = Math.min(bestNext, res.totalValue);
            } else if (res.status !== "infeasible") {
                anyTimedOut = true;
            }
        }

        if (bestNext === Infinity) {
            if (!anyTimedOut) {
                complete = true;
            }
            break;
        }

        if (bestNext > discovered[discovered.length - 1]) {
            discovered.push(bestNext);
        }
        if (bestNext >= maxValue) {
            complete = true;
            break;
        }
        cursor = bestNext + valueGcd;
    }

    return {
        priceOptions: discovered.map((value) => ({ value })),
        priceOptionsComplete: complete,
    };
}

function solveKnownItemsOnly(solverItems, knownItems, options) {
    const knownGroups = aggregateKnownItems(knownItems);
    if (knownGroups.length === 0) {
        return {
            feasible: true,
            empty: true,
            isExact: true,
            minValue: 0,
            maxValue: 0,
            isPointExact: true,
            minArea: 0,
            maxArea: 0,
            minItems: 0,
            maxItems: 0,
            isItemRangeExact: true,
            minSolution: { totalValue: 0, totalArea: 0, totalItems: 0 },
            maxSolution: { totalValue: 0, totalArea: 0, totalItems: 0 },
            priceOptions: [],
            priceOptionsComplete: true,
            scenarios: [],
        };
    }

    let minValue = 0;
    let maxValue = 0;
    let minArea = 0;
    let maxArea = 0;
    let totalItems = 0;

    let valueSet = new Set([0]);
    let dpCapped = false;

    for (const k of knownGroups) {
        const matches = solverItems.filter((v) => {
            if (k.quality && v.quality !== k.quality) return false;
            if (k.category && v.category !== k.category) return false;
            if (k.silhouette && v.silhouette !== k.silhouette) return false;
            if (k.mode === "exact" && v.value !== k.value) return false;
            return true;
        });

        if (matches.length === 0) {
            return {
                feasible: false,
                reason: "Có vật phẩm đã thêm không tồn tại trong bet.json.",
                scenarios: [],
            };
        }

        const vals = matches.map((m) => m.value);
        const areas = matches.map((m) => m.area);
        const kMinVal = Math.min(...vals);
        const kMaxVal = Math.max(...vals);
        const kMinArea = Math.min(...areas);
        const kMaxArea = Math.max(...areas);

        minValue += k.count * kMinVal;
        maxValue += k.count * kMaxVal;
        minArea += k.count * kMinArea;
        maxArea += k.count * kMaxArea;
        totalItems += k.count;

        const uniqueMatchVals = [...new Set(vals)];

        if (!dpCapped) {
            if (uniqueMatchVals.length === 1) {
                const addVal = k.count * uniqueMatchVals[0];
                valueSet = new Set([...valueSet].map((v) => v + addVal));
            } else {
                for (let step = 0; step < k.count; step++) {
                    const next = new Set();
                    for (const prev of valueSet) {
                        for (const mv of uniqueMatchVals) {
                            next.add(prev + mv);
                            if (next.size > 500) {
                                dpCapped = true;
                                break;
                            }
                        }
                        if (dpCapped) break;
                    }
                    if (dpCapped) break;
                    valueSet = next;
                }
            }
        }
    }

    if (minArea > options.maxArea) {
        return {
            feasible: false,
            reason: `Tổng số ô tối thiểu của các vật phẩm đã thêm (${minArea} ô) vượt quá giới hạn tối đa (${options.maxArea} ô).`,
            scenarios: [],
        };
    }

    const sortedValues = dpCapped
        ? [minValue, ...(minValue === maxValue ? [] : [maxValue])]
        : [...valueSet].sort((a, b) => a - b);
    const priceOptions = sortedValues.slice(0, MAX_PRICE_OPTIONS).map((value) => ({ value }));
    const priceOptionsComplete = !dpCapped && sortedValues.length <= MAX_PRICE_OPTIONS;

    return {
        feasible: true,
        isExact: true,
        minValue,
        maxValue,
        isPointExact: minValue === maxValue,
        minArea,
        maxArea,
        minItems: totalItems,
        maxItems: totalItems,
        isItemRangeExact: true,
        minSolution: { totalValue: minValue, totalArea: minArea, totalItems },
        maxSolution: { totalValue: maxValue, totalArea: maxArea, totalItems },
        priceOptions,
        priceOptionsComplete,
        scenarios: [],
    };
}

export function solveCrateValue(highs, solverItems, clues, rawOptions = {}, knownItems = []) {
    const knownGroups = aggregateKnownItems(knownItems);
    const avgCellClues = clues.filter((c) => c.type === "avg_value_per_cell_crate");
    const options = {
        minArea: rawOptions.minArea ?? DEFAULT_MIN_OCCUPIED_CELLS,
        maxArea: rawOptions.maxArea ?? DEFAULT_MAX_OCCUPIED_CELLS,
        timeLimit: rawOptions.timeLimit ?? 2.0,
    };

    if (options.minArea > options.maxArea || options.minArea < 1 || options.maxArea > 120) {
        return {
            feasible: false,
            reason: "Khoảng số ô chiếm dụng không hợp lệ (phải nằm trong 1–120 và Min ≤ Max).",
            scenarios: [],
        };
    }

    if (clues.length === 0) {
        return solveKnownItemsOnly(solverItems, knownItems, options);
    }

    const hqClues = clues.filter((c) => c.type === "highest_quality");
    const uniqueHqs = [...new Set(hqClues.map((c) => c.quality))];
    if (uniqueHqs.length > 1) {
        return {
            feasible: false,
            reason: `Mâu thuẫn gợi ý phẩm chất cao nhất (${uniqueHqs.join(" và ")}).`,
            scenarios: [],
        };
    }

    const needsQMaxBranching =
        uniqueHqs.length === 0 &&
        clues.some(
            (c) =>
                c.type === "total_area_highest_quality" ||
                c.type === "single_item_area_highest_quality",
        );

    const candidates =
        uniqueHqs.length === 1 ? [uniqueHqs[0]] : needsQMaxBranching ? QUALITIES : [null];

    if (avgCellClues.length > 0) {
        return solveWithAvgCellClues(
            highs,
            solverItems,
            clues,
            knownGroups,
            candidates,
            avgCellClues,
            options,
        );
    }

    const scenarios = [];
    const feasibleQMaxList = [];
    let globalMin = Infinity;
    let globalMax = -Infinity;
    let bestMinSolution = null;
    let bestMaxSolution = null;
    let allExact = true;
    let anyTimedOut = false;

    for (const qMax of candidates) {
        const activeVars =
            qMax === null
                ? solverItems
                : solverItems.filter((v) => QUALITY_RANK[v.quality] <= QUALITY_RANK[qMax]);

        const minRes = solveSingleDirection(
            highs,
            activeVars,
            clues,
            knownGroups,
            qMax,
            highs.constants.objectiveSense.minimize,
            options,
        );

        if (minRes.status === "infeasible") {
            if (qMax !== null) scenarios.push({ qMax, feasible: false });
            continue;
        }

        const maxRes = solveSingleDirection(
            highs,
            activeVars,
            clues,
            knownGroups,
            qMax,
            highs.constants.objectiveSense.maximize,
            options,
        );

        if (maxRes.status === "infeasible") {
            if (qMax !== null) scenarios.push({ qMax, feasible: false });
            continue;
        }

        if (minRes.status === "error" || maxRes.status === "error") {
            continue;
        }

        let resolvedMin = minRes;
        let resolvedMax = maxRes;

        if (minRes.status === "timelimit_no_primal" && maxRes.status !== "timelimit_no_primal") {
            anyTimedOut = true;
            resolvedMin = {
                ...maxRes,
                isExact: false,
                totalValue: minRes.dualBound ?? maxRes.totalValue,
            };
        } else if (
            maxRes.status === "timelimit_no_primal" &&
            minRes.status !== "timelimit_no_primal"
        ) {
            anyTimedOut = true;
            resolvedMax = {
                ...minRes,
                isExact: false,
                totalValue: maxRes.dualBound ?? minRes.totalValue,
            };
        } else if (
            minRes.status === "timelimit_no_primal" &&
            maxRes.status === "timelimit_no_primal"
        ) {
            anyTimedOut = true;
            continue;
        }

        if (!resolvedMin.isExact || !resolvedMax.isExact) allExact = false;

        feasibleQMaxList.push(qMax);
        scenarios.push({
            qMax,
            feasible: true,
            minValue: resolvedMin.totalValue,
            maxValue: resolvedMax.totalValue,
            minSolution: resolvedMin,
            maxSolution: resolvedMax,
        });

        if (resolvedMin.totalValue < globalMin) {
            globalMin = resolvedMin.totalValue;
            bestMinSolution = resolvedMin;
        }
        if (resolvedMax.totalValue > globalMax) {
            globalMax = resolvedMax.totalValue;
            bestMaxSolution = resolvedMax;
        }
    }

    if (!bestMinSolution || !bestMaxSolution) {
        if (anyTimedOut) {
            return {
                feasible: false,
                timedOut: true,
                reason: "Hết thời gian tính toán trước khi tìm được tổ hợp hợp lệ. Hãy thêm gợi ý để thu hẹp phạm vi tìm kiếm.",
                scenarios,
            };
        }
        return {
            feasible: false,
            reason: "Không có tổ hợp vật phẩm nào trong hòm 12×10 thỏa mãn đồng thời tất cả gợi ý.",
            scenarios,
        };
    }

    // Compute true feasible [minItems..maxItems] and [minArea..maxArea] across valid combinations
    let minItems = Math.min(bestMinSolution.totalItems, bestMaxSolution.totalItems);
    let maxItems = Math.max(bestMinSolution.totalItems, bestMaxSolution.totalItems);
    let minAreaFound = Math.min(bestMinSolution.totalArea, bestMaxSolution.totalArea);
    let maxAreaFound = Math.max(bestMinSolution.totalArea, bestMaxSolution.totalArea);
    let itemRangeExact = allExact;

    for (const qMax of feasibleQMaxList) {
        const activeVars =
            qMax === null
                ? solverItems
                : solverItems.filter((v) => QUALITY_RANK[v.quality] <= QUALITY_RANK[qMax]);

        const minItemRes = solveSingleDirection(
            highs,
            activeVars,
            clues,
            knownGroups,
            qMax,
            highs.constants.objectiveSense.minimize,
            options,
            {
                unitCost: true,
                minTotalValue: globalMin,
                maxTotalValue: globalMax,
                timeLimit: 0.6,
            },
        );
        if (minItemRes.status === "optimal" || minItemRes.status === "timelimit") {
            minItems = Math.min(minItems, minItemRes.totalItems);
            if (minItemRes.status !== "optimal") itemRangeExact = false;
        }

        const maxItemRes = solveSingleDirection(
            highs,
            activeVars,
            clues,
            knownGroups,
            qMax,
            highs.constants.objectiveSense.maximize,
            options,
            {
                unitCost: true,
                minTotalValue: globalMin,
                maxTotalValue: globalMax,
                timeLimit: 0.6,
            },
        );
        if (maxItemRes.status === "optimal" || maxItemRes.status === "timelimit") {
            maxItems = Math.max(maxItems, maxItemRes.totalItems);
            if (maxItemRes.status !== "optimal") itemRangeExact = false;
        }

        if (options.minArea < options.maxArea) {
            const minAreaRes = solveSingleDirection(
                highs,
                activeVars,
                clues,
                knownGroups,
                qMax,
                highs.constants.objectiveSense.minimize,
                options,
                {
                    areaCost: true,
                    minTotalValue: globalMin,
                    maxTotalValue: globalMax,
                    timeLimit: 0.5,
                },
            );
            if (minAreaRes.status === "optimal" || minAreaRes.status === "timelimit") {
                minAreaFound = Math.min(minAreaFound, minAreaRes.totalArea);
            }

            const maxAreaRes = solveSingleDirection(
                highs,
                activeVars,
                clues,
                knownGroups,
                qMax,
                highs.constants.objectiveSense.maximize,
                options,
                {
                    areaCost: true,
                    minTotalValue: globalMin,
                    maxTotalValue: globalMax,
                    timeLimit: 0.5,
                },
            );
            if (maxAreaRes.status === "optimal" || maxAreaRes.status === "timelimit") {
                maxAreaFound = Math.max(maxAreaFound, maxAreaRes.totalArea);
            }
        }
    }

    const { priceOptions, priceOptionsComplete } = enumeratePriceOptions(
        highs,
        solverItems,
        clues,
        knownGroups,
        feasibleQMaxList,
        globalMin,
        globalMax,
        options,
    );

    return {
        feasible: true,
        isExact: allExact,
        minValue: globalMin,
        maxValue: globalMax,
        isPointExact: globalMin === globalMax,
        minArea: minAreaFound,
        maxArea: maxAreaFound,
        minItems,
        maxItems,
        isItemRangeExact: itemRangeExact,
        minSolution: bestMinSolution,
        maxSolution: bestMaxSolution,
        priceOptions,
        priceOptionsComplete,
        scenarios: candidates[0] !== null ? scenarios : [],
    };
}
