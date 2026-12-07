import {
  DEFAULT_MAX_OCCUPIED_CELLS,
  DEFAULT_MIN_OCCUPIED_CELLS,
  QUALITIES,
  QUALITY_RANK,
} from '../data/items.js';

const VALUE_SCALE = 1000;
const AVG_ROUND_TOL = 0.005001; // Rounded to 2 decimal places: |true_avg - M| <= 0.005
const MAX_PRICE_OPTIONS = 40;
const MAX_SOLVER_COMBOS = 40;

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

function nCkBigInt(n, k) {
  if (k <= 0 || k >= n) return 1n;
  const kk = Math.min(k, n - k);
  let res = 1n;
  for (let i = 1n; i <= BigInt(kk); i++) {
    res = (res * (BigInt(n) - i + 1n)) / i;
  }
  return res;
}

function computeConcreteMultiplicity(counts, activeVars) {
  let total = 1n;
  for (let i = 0; i < activeVars.length; i++) {
    const c = counts[i];
    if (c <= 0) continue;
    const k = activeVars[i].variants?.length || 1;
    if (k > 1) {
      total *= nCkBigInt(c + k - 1, k - 1);
      if (total > 1_000_000_000n) return 1_000_000_000n;
    }
  }
  return total;
}

function aggregateKnownItems(knownItems = []) {
  const map = new Map();
  for (const item of knownItems) {
    const cnt = Math.max(0, Math.floor(Number(item.count) || 0));
    if (cnt <= 0) continue;
    const isExact = item.mode === 'exact' && item.value !== undefined && item.value !== null;
    const q = item.quality || null;
    const c = item.category || null;
    const s = item.silhouette || null;
    if (!isExact && !q && !c && !s) continue;

    const val = isExact ? Number(item.value) : null;
    const key = isExact ? `exact|${q}|${c}|${s}|${val}` : `partial|${q || '*'}|${c || '*'}|${s || '*'}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += cnt;
    } else {
      map.set(key, {
        mode: isExact ? 'exact' : 'partial',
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

function isPreCheckFeasible(clues, knownGroups, qMax, options) {
  if (qMax !== null) {
    const qMaxRank = QUALITY_RANK[qMax];
    for (const k of knownGroups) {
      if (k.quality && QUALITY_RANK[k.quality] > qMaxRank) {
        return false;
      }
    }
    for (const clue of clues) {
      if (clue.type === 'highest_quality' && clue.quality !== qMax) {
        return false;
      }
      if (
        (clue.type === 'count_by_quality' && QUALITY_RANK[clue.quality] > qMaxRank && clue.count > 0) ||
        (clue.type === 'total_value_by_quality' && QUALITY_RANK[clue.quality] > qMaxRank && clue.value > 0) ||
        (clue.type === 'total_area_by_quality' && QUALITY_RANK[clue.quality] > qMaxRank && clue.areaValue > 0) ||
        (clue.type === 'avg_value_per_item_by_quality' && QUALITY_RANK[clue.quality] > qMaxRank)
      ) {
        return false;
      }
      if (clue.type === 'total_area_highest_quality' && clue.areaValue <= 0) {
        return false;
      }
    }
  }
  if (options.minArea > options.maxArea) return false;
  return true;
}

function populateBaseModel(model, highs, activeVars, clues, knownGroups, qMax, options, extra = {}) {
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
    presolve: 'on',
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
  model.changeColsIntegrality({ kind: 'range', from: 0, to: n - 1 }, integrality);
  model.changeColsCost({ kind: 'range', from: 0, to: n - 1 }, costs);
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
      predFn(v) ? (v.value - (avgValue + AVG_ROUND_TOL)) / VALUE_SCALE : 0
    );
    addRowChecked(0, highs.infinity, (v) =>
      predFn(v) ? (v.value - (avgValue - AVG_ROUND_TOL)) / VALUE_SCALE : 0
    );
  };

  for (const clue of clues) {
    switch (clue.type) {
      case 'highest_quality':
        addRowChecked(1, highs.infinity, (v) => (v.quality === clue.quality ? 1 : 0));
        break;
      case 'total_count_crate':
        addRowChecked(clue.count, clue.count, () => 1);
        break;
      case 'count_by_quality':
        addRowChecked(clue.count, clue.count, (v) => (v.quality === clue.quality ? 1 : 0));
        break;
      case 'count_by_category':
        addRowChecked(clue.count, clue.count, (v) => (v.category === clue.category ? 1 : 0));
        break;
      case 'count_by_area':
        addRowChecked(clue.count, clue.count, (v) => (v.area === clue.area ? 1 : 0));
        break;
      case 'total_value_by_quality':
        addRowChecked(clue.value / VALUE_SCALE, clue.value / VALUE_SCALE, (v) =>
          v.quality === clue.quality ? v.value / VALUE_SCALE : 0
        );
        break;
      case 'total_value_by_category':
        addRowChecked(clue.value / VALUE_SCALE, clue.value / VALUE_SCALE, (v) =>
          v.category === clue.category ? v.value / VALUE_SCALE : 0
        );
        break;
      case 'total_value_by_area':
        addRowChecked(clue.value / VALUE_SCALE, clue.value / VALUE_SCALE, (v) =>
          v.area === clue.area ? v.value / VALUE_SCALE : 0
        );
        break;
      case 'total_area_by_quality':
        addRowChecked(clue.areaValue, clue.areaValue, (v) =>
          v.quality === clue.quality ? v.area : 0
        );
        break;
      case 'total_area_by_category':
        addRowChecked(clue.areaValue, clue.areaValue, (v) =>
          v.category === clue.category ? v.area : 0
        );
        break;
      case 'total_area_highest_quality':
        addRowChecked(clue.areaValue, clue.areaValue, (v) =>
          v.quality === qMax ? v.area : 0
        );
        break;
      case 'avg_value_per_item_by_quality':
        addAverageConstraints((v) => v.quality === clue.quality, clue.avgValue);
        break;
      case 'avg_value_per_item_by_category':
        addAverageConstraints((v) => v.category === clue.category, clue.avgValue);
        break;
      case 'avg_value_per_cell_crate':
        addRowChecked(-highs.infinity, 0, (v) =>
          (v.value - (clue.avgValue + AVG_ROUND_TOL) * v.area) / VALUE_SCALE
        );
        addRowChecked(0, highs.infinity, (v) =>
          (v.value - (clue.avgValue - AVG_ROUND_TOL) * v.area) / VALUE_SCALE
        );
        break;
      case 'single_item_area_highest_quality':
        addRowChecked(1, highs.infinity, (v) =>
          v.quality === qMax && v.area === clue.area ? 1 : 0
        );
        break;
      case 'avg_value_per_item_by_area':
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
      if (k.mode === 'exact' && v.value !== k.value) return 0;
      return 1;
    });
  }

  if (extra.minTotalValue !== undefined || extra.maxTotalValue !== undefined) {
    const lb = extra.minTotalValue !== undefined ? extra.minTotalValue / VALUE_SCALE : -highs.infinity;
    const ub = extra.maxTotalValue !== undefined ? extra.maxTotalValue / VALUE_SCALE : highs.infinity;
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
  extra = {}
) {
  if (!isPreCheckFeasible(clues, knownGroups, qMax, options)) {
    return { status: 'infeasible' };
  }

  const model = highs.createModel();
  try {
    const { structurallyInfeasible } = populateBaseModel(
      model,
      highs,
      activeVars,
      clues,
      knownGroups,
      qMax,
      options,
      { ...extra, sense }
    );

    if (structurallyInfeasible) {
      return { status: 'infeasible' };
    }

    model.run();
    const modelStatus = model.getModelStatus();
    const ms = highs.constants.modelStatus;

    if (modelStatus === ms.infeasible || modelStatus === ms.unboundedOrInfeasible) {
      return { status: 'infeasible' };
    }

    let primalValid = false;
    try {
      primalValid =
        model.info.get('primal_solution_status') === highs.constants.solutionStatus.feasible;
    } catch {
      primalValid = false;
    }

    if (modelStatus !== ms.optimal && !primalValid) {
      if (modelStatus === ms.timeLimit) {
        let dualBound = null;
        try {
          const rawDual = model.info.get('mip_dual_bound');
          if (Number.isFinite(rawDual) && Math.abs(rawDual) < highs.infinity * 0.5) {
            dualBound = Math.round(rawDual * VALUE_SCALE);
          }
        } catch {
          dualBound = null;
        }
        return { status: 'timelimit_no_primal', modelStatus, dualBound };
      }
      return { status: 'error', modelStatus };
    }

    const sol = model.getSolution();
    const n = activeVars.length;
    const counts = new Array(n);
    let totalValue = 0;
    let totalArea = 0;
    let totalItems = 0;

    for (let i = 0; i < n; i++) {
      const c = Math.max(0, Math.round(sol.colValue[i]));
      counts[i] = c;
      if (c > 0) {
        const v = activeVars[i];
        totalValue += c * v.value;
        totalArea += c * v.area;
        totalItems += c;
      }
    }

    const isExact = modelStatus === ms.optimal;
    let dualBound = totalValue;
    if (!isExact) {
      try {
        dualBound = Math.round(model.info.get('mip_dual_bound') * VALUE_SCALE);
      } catch {
        dualBound = totalValue;
      }
    }

    return {
      status: isExact ? 'optimal' : 'timelimit',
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

function enumeratePriceOptions(
  highs,
  solverItems,
  clues,
  knownGroups,
  feasibleQMaxList,
  minValue,
  maxValue,
  options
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

  const avgCellClues = clues.filter((c) => c.type === 'avg_value_per_cell_crate');

  // Fast exact path when avg_value_per_cell_crate is present: iterate integer areas [minArea..maxArea]
  if (avgCellClues.length > 0) {
    const byValue = new Map();
    const t0 = performance.now();
    let allChecked = true;

    for (let A = options.minArea; A <= options.maxArea; A++) {
      if (performance.now() - t0 > 2200) {
        allChecked = false;
        break;
      }

      const approxTargets = avgCellClues.map((c) => {
        const approx = c.avgValue * A;
        const rounded = Math.round(approx / valueGcd) * valueGcd;
        const ok = Math.abs(approx - rounded) <= AVG_ROUND_TOL * A + 1e-6;
        return { ok, rounded };
      });

      if (approxTargets.some((t) => !t.ok)) continue;
      const targetVal = approxTargets[0].rounded;
      if (approxTargets.some((t) => t.rounded !== targetVal)) continue;

      let areaFeasible = false;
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
            zeroCost: true,
            fixedArea: A,
            minTotalValue: targetVal,
            maxTotalValue: targetVal,
            timeLimit: 0.5,
          }
        );
        if (res.status === 'optimal') {
          areaFeasible = true;
          break;
        }
      }

      if (areaFeasible) {
        if (!byValue.has(targetVal)) {
          byValue.set(targetVal, []);
        }
        byValue.get(targetVal).push(A);
      }
    }

    const priceOptions = Array.from(byValue.entries())
      .map(([value, areas]) => ({ value, areas }))
      .sort((a, b) => a.value - b.value);

    return {
      priceOptions,
      priceOptionsComplete: allChecked,
    };
  }

  // General sequential value enumeration up to MAX_PRICE_OPTIONS within budget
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
          timeLimit: 0.35,
        }
      );
      if (res.status === 'optimal') {
        bestNext = Math.min(bestNext, res.totalValue);
      } else if (res.status !== 'infeasible') {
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

function addNoGoodCut(model, highs, counts, ubs) {
  const n = counts.length;
  const pos = [];
  const zeroIdx = [];
  for (let i = 0; i < n; i++) {
    if (counts[i] > 0) pos.push(i);
    else zeroIdx.push(i);
  }

  const cutIndices = [];
  const cutValues = [];

  if (zeroIdx.length > 0) {
    const z0Col = model.getDimensions().numCols;
    model.addVars(new Float64Array([0]), new Float64Array([1]));
    model.changeColIntegrality(z0Col, highs.constants.variableType.integer);
    model.addRow(0, highs.infinity, {
      indices: new Int32Array([...zeroIdx, z0Col]),
      values: new Float64Array([...zeroIdx.map(() => 1), -1]),
    });
    cutIndices.push(z0Col);
    cutValues.push(1);
  }

  for (const idx of pos) {
    const xStar = counts[idx];
    const U = ubs[idx];
    if (xStar >= 1) {
      const aCol = model.getDimensions().numCols;
      model.addVars(new Float64Array([0]), new Float64Array([1]));
      model.changeColIntegrality(aCol, highs.constants.variableType.integer);
      model.addRow(-highs.infinity, U, {
        indices: new Int32Array([idx, aCol]),
        values: new Float64Array([1, U - xStar + 1]),
      });
      cutIndices.push(aCol);
      cutValues.push(1);
    }
    if (xStar + 1 <= U) {
      const bCol = model.getDimensions().numCols;
      model.addVars(new Float64Array([0]), new Float64Array([1]));
      model.changeColIntegrality(bCol, highs.constants.variableType.integer);
      model.addRow(0, highs.infinity, {
        indices: new Int32Array([idx, bCol]),
        values: new Float64Array([1, -(xStar + 1)]),
      });
      cutIndices.push(bCol);
      cutValues.push(1);
    }
  }

  model.addRow(1, highs.infinity, {
    indices: new Int32Array(cutIndices),
    values: new Float64Array(cutValues),
  });
}

function countMatchingCombinations(
  highs,
  solverItems,
  clues,
  knownGroups,
  feasibleBranches,
  options,
  priceOptions = []
) {
  const t0 = performance.now();
  const budgetMs = 950;
  let solverCount = 0;
  let concreteCount = 0n;
  let allExhausted = true;

  const firstExactPrice = priceOptions.find((p) => p.areas && p.areas.length > 0);

  for (const branch of feasibleBranches) {
    const { qMax, seeds } = branch;
    const activeVars =
      qMax === null
        ? solverItems
        : solverItems.filter((v) => QUALITY_RANK[v.quality] <= QUALITY_RANK[qMax]);
    const n = activeVars.length;

    const uniqueSeeds = [];
    const seenKeys = new Set();
    for (const s of seeds) {
      if (!s || !s.counts || s.counts.length !== n) continue;
      const key = s.counts.join(',');
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        uniqueSeeds.push(s.counts);
      }
    }

    for (const counts of uniqueSeeds) {
      solverCount += 1;
      concreteCount += computeConcreteMultiplicity(counts, activeVars);
    }

    if (solverCount >= MAX_SOLVER_COMBOS || performance.now() - t0 >= budgetMs) {
      allExhausted = false;
      continue;
    }

    // If we have discretized (area, value) options, count inside the first one first for fast enumeration
    const extraOpts =
      firstExactPrice && priceOptions.length > 1
        ? {
            sense: highs.constants.objectiveSense.minimize,
            fixedArea: firstExactPrice.areas[0],
            minTotalValue: firstExactPrice.value,
            maxTotalValue: firstExactPrice.value,
            timeLimit: 0.7,
          }
        : { sense: highs.constants.objectiveSense.minimize, timeLimit: 0.7 };

    const model = highs.createModel();
    try {
      const { structurallyInfeasible, ubs } = populateBaseModel(
        model,
        highs,
        activeVars,
        clues,
        knownGroups,
        qMax,
        options,
        extraOpts
      );
      if (structurallyInfeasible) continue;

      if (extraOpts.fixedArea !== undefined) {
        allExhausted = false;
      }

      for (const counts of uniqueSeeds) {
        addNoGoodCut(model, highs, counts, ubs);
      }

      let branchExhausted = false;
      while (solverCount < MAX_SOLVER_COMBOS && performance.now() - t0 < budgetMs) {
        model.run();
        const st = model.getModelStatus();
        const ms = highs.constants.modelStatus;
        if (st === ms.infeasible || st === ms.unboundedOrInfeasible) {
          branchExhausted = true;
          break;
        }
        if (st !== ms.optimal) {
          break;
        }

        const sol = model.getSolution().colValue;
        const counts = new Array(n);
        for (let i = 0; i < n; i++) {
          counts[i] = Math.max(0, Math.round(sol[i]));
        }

        const key = counts.join(',');
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          solverCount += 1;
          concreteCount += computeConcreteMultiplicity(counts, activeVars);
        }

        addNoGoodCut(model, highs, counts, ubs);
      }

      if (!branchExhausted && solverCount < MAX_SOLVER_COMBOS && performance.now() - t0 < budgetMs) {
        model.run();
        const st = model.getModelStatus();
        const ms = highs.constants.modelStatus;
        if (st === ms.infeasible || st === ms.unboundedOrInfeasible) {
          branchExhausted = true;
        }
      }

      if (!branchExhausted) {
        allExhausted = false;
      }
    } finally {
      model.dispose();
    }
  }

  return {
    solverCount,
    concreteCount: concreteCount > 1_000_000_000n ? null : Number(concreteCount),
    concreteOverflow: concreteCount > 1_000_000_000n,
    isExactCount: allExhausted,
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
      comboStats: { solverCount: 0, concreteCount: 0, concreteOverflow: false, isExactCount: true },
      scenarios: [],
    };
  }

  let minValue = 0;
  let maxValue = 0;
  let minArea = 0;
  let maxArea = 0;
  let totalItems = 0;
  let solverCombos = 1n;
  let concreteCombos = 1n;

  // Dynamic programming over achievable total values (capped at 500 distinct sums for instant speed)
  let valueSet = new Set([0]);
  let dpCapped = false;

  for (const k of knownGroups) {
    const matches = solverItems.filter((v) => {
      if (k.quality && v.quality !== k.quality) return false;
      if (k.category && v.category !== k.category) return false;
      if (k.silhouette && v.silhouette !== k.silhouette) return false;
      if (k.mode === 'exact' && v.value !== k.value) return false;
      return true;
    });

    if (matches.length === 0) {
      return {
        feasible: false,
        reason: 'Có vật phẩm đã thêm không tồn tại trong bet.json.',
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
    solverCombos *= nCkBigInt(k.count + matches.length - 1, matches.length - 1);
    const totalConcreteVariants = matches.reduce((s, m) => s + (m.variants?.length || 1), 0);
    concreteCombos *= nCkBigInt(k.count + totalConcreteVariants - 1, totalConcreteVariants - 1);
    if (solverCombos > 1_000_000_000n) solverCombos = 1_000_000_000n;
    if (concreteCombos > 1_000_000_000n) concreteCombos = 1_000_000_000n;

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

  const sortedValues = dpCapped ? [minValue, ...(minValue === maxValue ? [] : [maxValue])] : [...valueSet].sort((a, b) => a - b);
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
    comboStats: {
      solverCount: solverCombos > 1_000_000_000n ? 1_000_000_000 : Number(solverCombos),
      concreteCount: concreteCombos > 1_000_000_000n ? null : Number(concreteCombos),
      concreteOverflow: concreteCombos > 1_000_000_000n,
      isExactCount: concreteCombos <= 1_000_000_000n,
    },
    scenarios: [],
  };
}

export function solveCrateValue(
  highs,
  solverItems,
  clues,
  rawOptions = {},
  knownItems = []
) {
  const knownGroups = aggregateKnownItems(knownItems);
  const hasAvgCellClue = clues.some((c) => c.type === 'avg_value_per_cell_crate');
  const options = {
    minArea: rawOptions.minArea ?? DEFAULT_MIN_OCCUPIED_CELLS,
    maxArea: rawOptions.maxArea ?? DEFAULT_MAX_OCCUPIED_CELLS,
    timeLimit: rawOptions.timeLimit ?? (hasAvgCellClue ? 1.5 : 3),
  };

  if (options.minArea > options.maxArea || options.minArea < 1 || options.maxArea > 120) {
    return {
      feasible: false,
      reason: 'Khoảng số ô chiếm dụng không hợp lệ (phải nằm trong 1–120 và Min ≤ Max).',
      scenarios: [],
    };
  }

  // When no global clues are entered, calculate directly from known items (exact + worst/best partial)
  if (clues.length === 0) {
    return solveKnownItemsOnly(solverItems, knownItems, options);
  }

  const hqClues = clues.filter((c) => c.type === 'highest_quality');
  const uniqueHqs = [...new Set(hqClues.map((c) => c.quality))];
  if (uniqueHqs.length > 1) {
    return {
      feasible: false,
      reason: `Mâu thuẫn gợi ý phẩm chất cao nhất (${uniqueHqs.join(' và ')}).`,
      scenarios: [],
    };
  }

  const needsQMaxBranching =
    uniqueHqs.length === 0 &&
    clues.some(
      (c) =>
        c.type === 'total_area_highest_quality' || c.type === 'single_item_area_highest_quality'
    );

  const candidates =
    uniqueHqs.length === 1 ? [uniqueHqs[0]] : needsQMaxBranching ? QUALITIES : [null];

  const scenarios = [];
  const feasibleQMaxList = [];
  const feasibleBranches = [];
  let globalMin = Infinity;
  let globalMax = -Infinity;
  let bestMinSolution = null;
  let bestMaxSolution = null;
  let allExact = true;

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
      options
    );

    if (minRes.status === 'infeasible') {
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
      options
    );

    if (maxRes.status === 'infeasible') {
      if (qMax !== null) scenarios.push({ qMax, feasible: false });
      continue;
    }

    if (minRes.status === 'error' || maxRes.status === 'error') {
      continue;
    }

    let resolvedMin = minRes;
    let resolvedMax = maxRes;

    if (minRes.status === 'timelimit_no_primal' && maxRes.status !== 'timelimit_no_primal') {
      resolvedMin = {
        ...maxRes,
        isExact: false,
        totalValue: minRes.dualBound ?? maxRes.totalValue,
      };
    } else if (maxRes.status === 'timelimit_no_primal' && minRes.status !== 'timelimit_no_primal') {
      resolvedMax = {
        ...minRes,
        isExact: false,
        totalValue: maxRes.dualBound ?? minRes.totalValue,
      };
    } else if (
      minRes.status === 'timelimit_no_primal' &&
      maxRes.status === 'timelimit_no_primal'
    ) {
      continue;
    }

    if (!resolvedMin.isExact || !resolvedMax.isExact) allExact = false;

    feasibleQMaxList.push(qMax);
    feasibleBranches.push({
      qMax,
      seeds: [
        minRes.status !== 'timelimit_no_primal' ? minRes : null,
        maxRes.status !== 'timelimit_no_primal' ? maxRes : null,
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
    return {
      feasible: false,
      reason: 'Không có tổ hợp vật phẩm nào trong hòm 12×10 thỏa mãn đồng thời tất cả gợi ý.',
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
    options
  );

  if (priceOptionsComplete && priceOptions.length > 0) {
    globalMin = priceOptions[0].value;
    globalMax = priceOptions[priceOptions.length - 1].value;
    allExact = true;
    const minAreas = priceOptions[0].areas;
    const maxAreas = priceOptions[priceOptions.length - 1].areas;
    bestMinSolution = {
      ...bestMinSolution,
      isExact: true,
      totalValue: globalMin,
      ...(minAreas?.length ? { totalArea: minAreas[0] } : {}),
    };
    bestMaxSolution = {
      ...bestMaxSolution,
      isExact: true,
      totalValue: globalMax,
      ...(maxAreas?.length ? { totalArea: maxAreas[maxAreas.length - 1] } : {}),
    };
  }

  const comboStats = countMatchingCombinations(
    highs,
    solverItems,
    clues,
    knownGroups,
    feasibleBranches,
    options,
    priceOptions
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
    comboStats,
    scenarios: candidates[0] !== null ? scenarios : [],
  };
}
