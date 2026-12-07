import {
    DEFAULT_MAX_OCCUPIED_CELLS,
    DEFAULT_MIN_OCCUPIED_CELLS,
    QUALITIES,
    QUALITY_RANK,
} from "../data/items.js";

const VALUE_SCALE = 1000;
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
 * Merge variables that are indistinguishable under the active clues & knownItems
 * to eliminate branch-and-bound symmetry in HiGHS.
 */
function compressActiveVars(activeVars, clues, knownGroups) {
    const usesCategory =
        clues.some((c) => c.category !== undefined) || knownGroups.some((k) => k.category !== null);
    const usesSilhouette = knownGroups.some((k) => k.silhouette !== null);

    const map = new Map();
    const repIndices = [];

    for (let i = 0; i < activeVars.length; i++) {
        const v = activeVars[i];
        const key = `${v.quality}|${usesCategory ? v.category : "*"}|${usesSilhouette ? v.silhouette : "*"}|${v.area}|${v.value}`;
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

function isPreCheckFeasible(clues, knownGroups, qMax, options) {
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
            if (clue.type === "total_area_highest_quality" && clue.areaValue <= 0) {
                return false;
            }
        }
    }
    if (options.minArea > options.maxArea) return false;
    return true;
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
    if (n === 0) return { structurallyInfeasible: true, ubs: [] };

    let valueGcd = 0;
    for (let i = 0; i < n; i++) {
        valueGcd = gcd(valueGcd, activeVars[i].value);
    }
    const absGapCoin = valueGcd > 1 ? valueGcd - 0.5 : 0.5;

    model.options.set({
        output_flag: false,
        presolve: "on",
        mip_rel_gap: 0,
        mip_abs_gap: absGapCoin / VALUE_SCALE,
        time_limit: extra.timeLimit ?? 8,
    });

    const lbs = new Float64Array(n);
    const ubs = new Float64Array(n);
    const costs = new Float64Array(n);
    const integrality = new Int32Array(n).fill(highs.constants.variableType.integer);

    const effectiveMaxArea = extra.fixedArea ?? maxArea;
    for (let i = 0; i < n; i++) {
        const v = activeVars[i];
        lbs[i] = 0;
        const areaCap = Math.floor(effectiveMaxArea / v.area);
        ubs[i] = v.area === 9 ? Math.min(12, areaCap) : areaCap;
        costs[i] = extra.zeroCost ? 0 : v.value / VALUE_SCALE;
    }

    model.addVars(lbs, ubs);
    model.changeColsIntegrality({ kind: "range", from: 0, to: n - 1 }, integrality);
    model.changeColsCost({ kind: "range", from: 0, to: n - 1 }, costs);
    if (extra.sense !== undefined) {
        model.changeObjectiveSense(extra.sense);
    }

    let structurallyInfeasible = false;
    const addRowChecked = (lb, ub, coeffFn) => {
        if (structurallyInfeasible) return;
        const indices = [];
        const values = [];
        for (let i = 0; i < n; i++) {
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
        addRowChecked(1, highs.infinity, (v) => (predFn(v) ? 1 : 0));
        addRowChecked(-highs.infinity, 0, (v) =>
            predFn(v) ? (v.value - (avgValue + AVG_ROUND_TOL)) / VALUE_SCALE : 0,
        );
        addRowChecked(0, highs.infinity, (v) =>
            predFn(v) ? (v.value - (avgValue - AVG_ROUND_TOL)) / VALUE_SCALE : 0,
        );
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
                addRowChecked(clue.value / VALUE_SCALE, clue.value / VALUE_SCALE, (v) =>
                    v.quality === clue.quality ? v.value / VALUE_SCALE : 0,
                );
                break;
            case "total_value_by_category":
                addRowChecked(clue.value / VALUE_SCALE, clue.value / VALUE_SCALE, (v) =>
                    v.category === clue.category ? v.value / VALUE_SCALE : 0,
                );
                break;
            case "total_value_by_area":
                addRowChecked(clue.value / VALUE_SCALE, clue.value / VALUE_SCALE, (v) =>
                    v.area === clue.area ? v.value / VALUE_SCALE : 0,
                );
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
                        (v) => (v.value - (clue.avgValue + AVG_ROUND_TOL) * v.area) / VALUE_SCALE,
                    );
                    addRowChecked(
                        0,
                        highs.infinity,
                        (v) => (v.value - (clue.avgValue - AVG_ROUND_TOL) * v.area) / VALUE_SCALE,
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
            extra.minTotalValue !== undefined ? extra.minTotalValue / VALUE_SCALE : -highs.infinity;
        const ub =
            extra.maxTotalValue !== undefined ? extra.maxTotalValue / VALUE_SCALE : highs.infinity;
        addRowChecked(lb, ub, (v) => v.value / VALUE_SCALE);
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
    if (!isPreCheckFeasible(clues, knownGroups, qMax, options)) {
        return { status: "infeasible" };
    }

    const { compVars, repIndices, fullLength } = compressActiveVars(activeVars, clues, knownGroups);
    const model = highs.createModel();
    try {
        const { structurallyInfeasible } = populateBaseModel(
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
                try {
                    const rawDual = model.info.get("mip_dual_bound");
                    if (Number.isFinite(rawDual) && Math.abs(rawDual) < highs.infinity * 0.5) {
                        dualBound = Math.round(rawDual * VALUE_SCALE);
                    }
                } catch {
                    dualBound = null;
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
        if (!isExact) {
            try {
                dualBound = Math.round(model.info.get("mip_dual_bound") * VALUE_SCALE);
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

/**
 * Exact integer decomposition for avg_value_per_cell_crate:
 * Enumerate every integer area A in [minArea..maxArea], filter exact multiples
 * of valueGcd matching the rounded average, and solve exact integer feasibility.
 */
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

    const candidatePairs = [];
    for (let A = options.minArea; A <= options.maxArea; A++) {
        let vLow = -Infinity;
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
    const branchMap = new Map();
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
    const t0 = performance.now();

    for (const { area: A, targetVal } of candidatePairs) {
        if (performance.now() - t0 > 6500) {
            allChecked = false;
            anyTimedOut = true;
            break;
        }

        for (const qMax of candidates) {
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
                    zeroCost: true,
                    fixedArea: A,
                    minTotalValue: targetVal,
                    maxTotalValue: targetVal,
                    skipAvgCellClues: true,
                    timeLimit: 2.5,
                },
            );

            if (res.status === "optimal") {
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

                if (!branchMap.has(qMax)) {
                    branchMap.set(qMax, { qMax, seeds: [] });
                }
                branchMap.get(qMax).seeds.push(res);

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

    return {
        feasible: true,
        isExact: allChecked,
        minValue: globalMin,
        maxValue: globalMax,
        isPointExact: globalMin === globalMax && allChecked,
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

    const t0 = performance.now();
    const discovered = [minValue];
    let cursor = minValue + valueGcd;
    let complete = false;

    while (discovered.length < MAX_PRICE_OPTIONS && cursor <= maxValue) {
        if (performance.now() - t0 > 1200) break;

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
                    timeLimit: 0.5,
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
    let solverCombos = 1n;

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
        const distinctParamCount = matches.length;
        let binom = 1n;
        const kk = BigInt(Math.min(k.count, distinctParamCount - 1));
        const nn = BigInt(k.count + distinctParamCount - 1);
        for (let i = 1n; i <= kk; i++) {
            binom = (binom * (nn - i + 1n)) / i;
        }
        solverCombos *= binom;
        if (solverCombos > 1_000_000_000n) solverCombos = 1_000_000_000n;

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
        timeLimit: rawOptions.timeLimit ?? 4,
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

    // Fast exact integer-area decomposition whenever avg_value_per_cell_crate is present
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
    const feasibleBranches = [];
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
        feasibleBranches.push({
            qMax,
            seeds: [
                minRes.status !== "timelimit_no_primal" ? minRes : null,
                maxRes.status !== "timelimit_no_primal" ? maxRes : null,
            ],
        });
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
        minSolution: bestMinSolution,
        maxSolution: bestMaxSolution,
        priceOptions,
        priceOptionsComplete,
        scenarios: candidates[0] !== null ? scenarios : [],
    };
}
