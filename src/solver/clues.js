import { AREAS, CATEGORIES, QUALITIES } from "../data/items.js";

export const CLUE_TYPES = [
    {
        id: "highest_quality",
        label: "Phẩm chất cao nhất trong hòm",
        shortLabel: "Phẩm chất cao nhất",
        description: "Phẩm chất cao nhất xuất hiện trong hòm (Z > S > A > B > C).",
        params: ["quality"],
    },
    {
        id: "single_item_area_highest_quality",
        label: "Số ô chiếm dụng của vật ngẫu nhiên có phẩm chất cao nhất",
        shortLabel: "Số ô của 1 món cao nhất",
        description: "Trong các món có phẩm chất cao nhất, tồn tại ít nhất 1 món chiếm đúng X ô.",
        params: ["area"],
    },
    {
        id: "total_count_crate",
        label: "Tổng số lượng vật sưu tầm là X",
        shortLabel: "Tổng số món trong hòm",
        description: "Tổng số lượng toàn bộ các vật phẩm có trong hòm đồ.",
        params: ["count"],
    },
    {
        id: "count_by_quality",
        label: "Tổng số lượng vật sưu tầm phẩm chất X",
        shortLabel: "Số lượng theo phẩm chất",
        description: "Tổng số món đồ có phẩm chất X trong hòm.",
        params: ["quality", "count"],
    },
    {
        id: "count_by_category",
        label: "Tổng số lượng vật sưu tầm phân loại X",
        shortLabel: "Số lượng theo phân loại",
        description: "Tổng số món đồ thuộc phân loại X trong hòm.",
        params: ["category", "count"],
    },
    {
        id: "count_by_area",
        label: "Tổng số lượng vật sưu tầm chiếm X ô",
        shortLabel: "Số lượng theo số ô",
        description: "Tổng số món đồ có diện tích X ô (vd 2 ô gồm cả 1x2 và 2x1).",
        params: ["area", "count"],
    },
    {
        id: "total_value_by_quality",
        label: "Tổng giá trị vật sưu tầm phẩm chất X",
        shortLabel: "Tổng giá trị phẩm chất X",
        description: "Tổng giá trị Xu của tất cả vật phẩm có phẩm chất X.",
        params: ["quality", "value"],
    },
    {
        id: "total_value_by_category",
        label: "Tổng giá trị vật sưu tầm phân loại X",
        shortLabel: "Tổng giá trị phân loại X",
        description: "Tổng giá trị Xu của tất cả vật phẩm thuộc phân loại X.",
        params: ["category", "value"],
    },
    {
        id: "total_value_by_area",
        label: "Tổng giá trị vật sưu tầm chiếm X ô",
        shortLabel: "Tổng giá trị theo số ô",
        description: "Tổng giá trị Xu của tất cả vật phẩm có diện tích X ô.",
        params: ["area", "value"],
    },
    {
        id: "total_area_by_quality",
        label: "Tổng số ô của vật sưu tầm phẩm chất X",
        shortLabel: "Tổng số ô phẩm chất X",
        description: "Tổng diện tích (số ô) của tất cả vật phẩm phẩm chất X.",
        params: ["quality", "areaValue"],
    },
    {
        id: "total_area_by_category",
        label: "Tổng số ô của vật sưu tầm phân loại X",
        shortLabel: "Tổng số ô phân loại X",
        description: "Tổng diện tích (số ô) của tất cả vật phẩm thuộc phân loại X.",
        params: ["category", "areaValue"],
    },
    {
        id: "total_area_highest_quality",
        label: "Tổng số ô của vật sưu tầm ngẫu nhiên có phẩm chất cao nhất",
        shortLabel: "Tổng ô phẩm chất cao nhất",
        description: "Tổng số ô của toàn bộ các món đồ thuộc phẩm chất cao nhất trong hòm.",
        params: ["areaValue"],
    },
    {
        id: "avg_value_per_item_by_quality",
        label: "Giá trị trung bình mỗi món của tất cả vật sưu tầm phẩm chất X",
        shortLabel: "TB mỗi món phẩm chất X",
        description:
            "Tổng giá trị vật phẩm phẩm chất X chia cho số lượng món phẩm chất X (làm tròn 2 chữ số thập phân).",
        params: ["quality", "avgValue"],
    },
    {
        id: "avg_value_per_item_by_category",
        label: "Giá trị trung bình mỗi món của tất cả vật sưu tầm phân loại X",
        shortLabel: "TB mỗi món phân loại X",
        description:
            "Tổng giá trị phân loại X chia cho số lượng món phân loại X (làm tròn 2 chữ số thập phân).",
        params: ["category", "avgValue"],
    },
    {
        id: "avg_value_per_item_by_area",
        label: "Giá trị trung bình mỗi món của tất cả các vật sưu tầm chiếm X ô",
        shortLabel: "TB mỗi món chiếm X ô",
        description:
            "Trung bình giá trị các món diện tích X ô (vd 2 ô gồm cả 1x2 và 2x1; làm tròn 2 chữ số thập phân).",
        params: ["area", "avgValue"],
    },
    {
        id: "avg_value_per_cell_crate",
        label: "Giá trị trung bình mỗi ô trong hòm",
        shortLabel: "TB mỗi ô trong hòm",
        description:
            "Tổng giá trị hòm chia cho tổng số ô vật phẩm chiếm dụng (làm tròn 2 chữ số thập phân).",
        params: ["avgValue"],
    },
];

export const CLUE_TYPE_MAP = Object.fromEntries(CLUE_TYPES.map((t) => [t.id, t]));

export function createDefaultDraft(typeId = "highest_quality") {
    return {
        type: typeId,
        quality: QUALITIES[0],
        category: CATEGORIES[0],
        area: AREAS[1],
        count: 1,
        value: 1000000,
        areaValue: 6,
        avgValue: 200000,
    };
}

export function formatClueText(clue) {
    const fmtInt = (n) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(n);
    const fmtAvg = (n) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(n);
    switch (clue.type) {
        case "highest_quality":
            return `Phẩm chất cao nhất trong hòm: ${clue.quality}`;
        case "total_count_crate":
            return `Tổng số vật sưu tầm của hòm: ${fmtInt(clue.count)} món`;
        case "count_by_quality":
            return `Số lượng vật phẩm cấp ${clue.quality}: ${fmtInt(clue.count)} món`;
        case "count_by_category":
            return `Số lượng "${clue.category}": ${fmtInt(clue.count)} món`;
        case "count_by_area":
            return `Số lượng vật phẩm chiếm ${clue.area} ô: ${fmtInt(clue.count)} món`;
        case "total_value_by_quality":
            return `Tổng giá trị cấp ${clue.quality}: ${fmtInt(clue.value)}`;
        case "total_value_by_category":
            return `Tổng giá trị "${clue.category}": ${fmtInt(clue.value)}`;
        case "total_value_by_area":
            return `Tổng giá trị vật phẩm chiếm ${clue.area} ô: ${fmtInt(clue.value)}`;
        case "total_area_by_quality":
            return `Tổng số ô cấp ${clue.quality}: ${fmtInt(clue.areaValue)} ô`;
        case "total_area_by_category":
            return `Tổng số ô "${clue.category}": ${fmtInt(clue.areaValue)} ô`;
        case "total_area_highest_quality":
            return `Tổng số ô phẩm chất cao nhất: ${fmtInt(clue.areaValue)} ô`;
        case "avg_value_per_item_by_quality":
            return `TB mỗi món cấp ${clue.quality}: ${fmtAvg(clue.avgValue)}`;
        case "avg_value_per_item_by_category":
            return `TB mỗi món "${clue.category}": ${fmtAvg(clue.avgValue)}`;
        case "avg_value_per_cell_crate":
            return `TB mỗi ô trong hòm: ${fmtAvg(clue.avgValue)}`;
        case "single_item_area_highest_quality":
            return `Vật ngẫu nhiên phẩm chất cao nhất chiếm: ${clue.area} ô`;
        case "avg_value_per_item_by_area":
            return `TB mỗi món chiếm ${clue.area} ô: ${fmtAvg(clue.avgValue)}`;
        default:
            return clue.type;
    }
}
