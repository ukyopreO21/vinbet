import { Coins } from "lucide-react";
import { formatCoin } from "../data/items.js";

export default function PriceOptionsPanel({
    priceOptions,
    priceOptionsComplete,
    minValue,
    maxValue,
}) {
    if (!priceOptions) return null;

    const hasMaxIncluded = priceOptions.some((o) => o.value === maxValue);

    return (
        <div className="bg-panel border border-line rounded-[14px] p-4.5">
            <div className="flex items-center justify-between gap-2.5 mb-3.5">
                <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-ink-primary m-0">
                    <Coins size={16} className="text-volt" />
                    Các mức giá khả thi hiện tại của hòm đồ
                </h2>
                <span className="font-mono tabular-nums text-xs text-ink-secondary">
                    {priceOptionsComplete
                        ? `Đầy đủ ${priceOptions.length} mức giá`
                        : `Tìm thấy ${priceOptions.length}+ mức giá`}
                </span>
            </div>

            <div className="grid grid-cols-[repeat(auto-fill,minmax(175px,1fr))] gap-2.5">
                {priceOptions.map((opt) => {
                    const isMin = opt.value === minValue;
                    const isMax = opt.value === maxValue;
                    return (
                        <div
                            key={opt.value}
                            className={`border rounded-[10px] px-3.25 py-2.75 flex flex-col gap-1.5 ${
                                isMin && isMax
                                    ? "border-volt bg-volt/8"
                                    : isMin
                                      ? "bg-card border-sky-400/55"
                                      : isMax
                                        ? "bg-card border-amber-400/55"
                                        : "bg-card border-line"
                            }`}>
                            <div className="font-mono tabular-nums text-base font-bold text-ink-primary">
                                {formatCoin(opt.value)}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {isMin && isMax ? (
                                    <span className="text-[10.5px] font-bold px-1.75 py-0.5 rounded-full uppercase bg-volt text-page">
                                        Chính xác
                                    </span>
                                ) : isMin ? (
                                    <span className="text-[10.5px] font-bold px-1.75 py-0.5 rounded-full uppercase bg-sky-400/20 text-q-b">
                                        Thấp nhất
                                    </span>
                                ) : isMax ? (
                                    <span className="text-[10.5px] font-bold px-1.75 py-0.5 rounded-full uppercase bg-amber-400/20 text-q-s">
                                        Cao nhất
                                    </span>
                                ) : null}
                                {opt.areas && opt.areas.length > 0 && (
                                    <span className="font-mono tabular-nums text-[11px] text-ink-muted">
                                        {opt.areas.length === 1
                                            ? `${opt.areas[0]} ô`
                                            : `${opt.areas[0]}–${opt.areas[opt.areas.length - 1]} ô`}
                                    </span>
                                )}
                            </div>
                        </div>
                    );
                })}

                {!priceOptionsComplete && !hasMaxIncluded && (
                    <div className="bg-card border border-amber-400/55 rounded-[10px] px-3.25 py-2.75 flex flex-col gap-1.5">
                        <div className="font-mono tabular-nums text-base font-bold text-ink-primary">
                            {formatCoin(maxValue)}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10.5px] font-bold px-1.75 py-0.5 rounded-full uppercase bg-amber-400/20 text-q-s">
                                Cao nhất
                            </span>
                        </div>
                    </div>
                )}
            </div>

            {!priceOptionsComplete && (
                <p className="text-[11.5px] text-ink-muted mt-3 mb-0 leading-[1.4]">
                    Khoảng giá hiện tại còn quá nhiều mức giá trung gian trong đoạn{" "}
                    <span className="font-mono tabular-nums">{formatCoin(minValue)}</span> —{" "}
                    <span className="font-mono tabular-nums">{formatCoin(maxValue)}</span>. Hãy nhập
                    thêm gợi ý để liệt kê đầy đủ tất cả các mức giá còn lại.
                </p>
            )}
        </div>
    );
}
