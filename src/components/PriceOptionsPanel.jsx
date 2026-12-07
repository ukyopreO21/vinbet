import { Coins, Boxes } from 'lucide-react';
import { formatCoin } from '../data/items.js';

export default function PriceOptionsPanel({
  priceOptions,
  priceOptionsComplete,
  minValue,
  maxValue,
  comboStats,
}) {
  if (!priceOptions) return null;

  const renderComboNotice = () => {
    if (!comboStats) return null;
    const { solverCount, concreteCount, concreteOverflow, isExactCount } = comboStats;

    if (isExactCount && solverCount === 1 && concreteCount === 1) {
      return (
        <div className="combo-banner unique">
          <Boxes size={16} />
          <span>
            <strong>1 tổ hợp hòm đồ duy nhất</strong> thỏa mãn đồng thời các gợi ý đã nhập.
          </span>
        </div>
      );
    }

    if (isExactCount) {
      return (
        <div className="combo-banner">
          <Boxes size={16} />
          <span>
            Tìm thấy đúng{' '}
            <strong className="mono">{formatCoin(concreteCount)}</strong> tổ hợp vật phẩm phù
            hợp
            {solverCount !== concreteCount && (
              <>
                {' '}
                (tương ứng <strong className="mono">{solverCount}</strong> cấu hình nhóm giá/ô)
              </>
            )}
            . Không phải chỉ có một hòm đồ duy nhất.
          </span>
        </div>
      );
    }

    return (
      <div className="combo-banner">
        <Boxes size={16} />
        <span>
          Có hơn{' '}
          <strong className="mono">
            {concreteOverflow ? '1.000.000.000+' : `${formatCoin(concreteCount)}+`}
          </strong>{' '}
          tổ hợp vật phẩm phù hợp (đã kiểm tra <strong className="mono">{solverCount}+</strong>{' '}
          cấu hình nhóm giá/ô nhưng chưa hết). Hãy thêm gợi ý để thu hẹp.
        </span>
      </div>
    );
  };

  const hasMaxIncluded = priceOptions.some((o) => o.value === maxValue);

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <Coins size={16} />
          Các mức giá khả thi hiện tại của hòm đồ
        </h2>
        <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          {priceOptionsComplete
            ? `Đầy đủ ${priceOptions.length} mức giá`
            : `Tìm thấy ${priceOptions.length}+ mức giá`}
        </span>
      </div>

      {renderComboNotice()}

      <div className="price-options-grid">
        {priceOptions.map((opt) => {
          const isMin = opt.value === minValue;
          const isMax = opt.value === maxValue;
          return (
            <div
              key={opt.value}
              className={`price-option-card ${isMin && isMax ? 'exact' : isMin ? 'is-min' : isMax ? 'is-max' : ''}`}
            >
              <div className="price-option-val mono">{formatCoin(opt.value)}</div>
              <div className="price-option-meta">
                {isMin && isMax ? (
                  <span className="price-tag exact">Chính xác</span>
                ) : isMin ? (
                  <span className="price-tag min">Thấp nhất</span>
                ) : isMax ? (
                  <span className="price-tag max">Cao nhất</span>
                ) : null}
                {opt.areas && opt.areas.length > 0 && (
                  <span className="price-area-tag mono">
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
          <div className="price-option-card is-max">
            <div className="price-option-val mono">{formatCoin(maxValue)}</div>
            <div className="price-option-meta">
              <span className="price-tag max">Cao nhất</span>
            </div>
          </div>
        )}
      </div>

      {!priceOptionsComplete && (
        <p className="form-hint" style={{ marginTop: 12, marginBottom: 0 }}>
          Khoảng giá hiện tại còn quá nhiều mức giá trung gian trong đoạn{' '}
          <span className="mono">{formatCoin(minValue)}</span> —{' '}
          <span className="mono">{formatCoin(maxValue)}</span>. Hãy nhập thêm gợi ý để liệt kê
          đầy đủ tất cả các mức giá còn lại.
        </p>
      )}
    </div>
  );
}
