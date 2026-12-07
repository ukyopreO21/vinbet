import loadHighs from "highs";
import { SOLVER_ITEMS } from "../data/items.js";
import { solveCrateValue } from "./milpSolver.js";

let highsPromise = null;

function getHighs() {
    if (!highsPromise) {
        highsPromise = loadHighs({
            locateFile: (file) => `${import.meta.env.BASE_URL}${file}`,
        });
    }
    return highsPromise;
}

self.onmessage = async (event) => {
    const { requestId, clues, options, knownItems } = event.data;
    try {
        const t0 = performance.now();
        const highs = await getHighs();
        const result = solveCrateValue(highs, SOLVER_ITEMS, clues, options, knownItems);
        const elapsedMs = Math.round(performance.now() - t0);
        self.postMessage({
            requestId,
            ok: true,
            result,
            elapsedMs,
        });
    } catch (err) {
        self.postMessage({
            requestId,
            ok: false,
            error: err?.message || String(err),
        });
    }
};
