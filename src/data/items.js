import rawBetData from "../../bet.json" with { type: "json" };

export const QUALITIES = ["Z", "S", "A", "B", "C"];

export const QUALITY_RANK = {
    Z: 4,
    S: 3,
    A: 2,
    B: 1,
    C: 0,
};

export const CATEGORIES = [
    "Trang Bị Chiến Thuật",
    "Vật Tư Công Nghiệp",
    "Trang Sức Đá Quý",
    "Tệp Nghe Nhìn",
    "Sưu Tầm Lưu Niệm",
    "Trang Phục & Đồ Dùng",
];

export const AREAS = [1, 2, 4, 6, 9, 12];

export const SILHOUETTES = ["1x1", "1x2", "2x1", "2x2", "2x3", "3x2", "3x3", "3x4", "4x3"];

export const CRATE_WIDTH = 12;
export const CRATE_HEIGHT = 10;
export const CRATE_TOTAL_CELLS = CRATE_WIDTH * CRATE_HEIGHT;
export const DEFAULT_MIN_OCCUPIED_CELLS = 84;
export const DEFAULT_MAX_OCCUPIED_CELLS = 120;

export function parseSilhouette(silhouette) {
    const [wStr, hStr] = String(silhouette || "1x1").split("x");
    const width = Math.max(1, parseInt(wStr, 10) || 1);
    const height = Math.max(1, parseInt(hStr, 10) || 1);
    return { width, height, area: width * height };
}

export const ALL_ITEMS = rawBetData.map((item, idx) => {
    const { width, height, area } = parseSilhouette(item.silhouette);
    return {
        id: idx,
        quality: item.quality,
        category: item.categary ?? item.category ?? "",
        silhouette: item.silhouette,
        width,
        height,
        area,
        value: Number(item.value),
        icon: item.icon || "",
    };
});

/**
 * Group identical (quality, category, silhouette, value) items into solver variables.
 */
export const SOLVER_ITEMS = (() => {
    const map = new Map();
    for (const item of ALL_ITEMS) {
        const key = `${item.quality}|${item.category}|${item.silhouette}|${item.value}`;
        let entry = map.get(key);
        if (!entry) {
            entry = {
                index: map.size,
                quality: item.quality,
                category: item.category,
                silhouette: item.silhouette,
                area: item.area,
                value: item.value,
                variants: [],
            };
            map.set(key, entry);
        }
        entry.variants.push(item);
    }
    return Array.from(map.values());
})();

export function formatCoin(val) {
    if (val === null || val === undefined || Number.isNaN(val)) return "—";
    return new Intl.NumberFormat("vi-VN").format(Math.round(val));
}
