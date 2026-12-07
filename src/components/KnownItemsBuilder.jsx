import { useMemo, useState } from 'react';
import { PackagePlus, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  ALL_ITEMS,
  CATEGORIES,
  QUALITIES,
  SILHOUETTES,
  formatCoin,
} from '../data/items.js';
import QualityBadge from './QualityBadge.jsx';

export default function KnownItemsBuilder({
  knownItems,
  onAddKnownItem,
  onRemoveKnownItem,
  onClearKnownItems,
}) {
  const [mode, setMode] = useState('exact'); // 'exact' | 'partial'

  // Mode 1: Exact item picker state
  const [filterQuality, setFilterQuality] = useState('ALL');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterSilhouette, setFilterSilhouette] = useState('ALL');
  const [selectedItemId, setSelectedItemId] = useState(() => ALL_ITEMS[0]?.id ?? 0);
  const [exactCount, setExactCount] = useState(1);

  // Mode 2: Partial clue state (at least 1 of 3)
  const [partialQuality, setPartialQuality] = useState('');
  const [partialCategory, setPartialCategory] = useState('');
  const [partialSilhouette, setPartialSilhouette] = useState('');
  const [partialCount, setPartialCount] = useState(1);

  const filteredExactItems = useMemo(() => {
    return ALL_ITEMS.filter((it) => {
      if (filterQuality !== 'ALL' && it.quality !== filterQuality) return false;
      if (filterCategory !== 'ALL' && it.category !== filterCategory) return false;
      if (filterSilhouette !== 'ALL' && it.silhouette !== filterSilhouette) return false;
      return true;
    });
  }, [filterQuality, filterCategory, filterSilhouette]);

  const activeSelectedItem = useMemo(() => {
    return (
      filteredExactItems.find((it) => it.id === Number(selectedItemId)) ||
      filteredExactItems[0] ||
      null
    );
  }, [filteredExactItems, selectedItemId]);

  const hasAtLeastOnePartial = Boolean(
    partialQuality || partialCategory || partialSilhouette
  );

  const partialMatches = useMemo(() => {
    if (!hasAtLeastOnePartial) return [];
    return ALL_ITEMS.filter((it) => {
      if (partialQuality && it.quality !== partialQuality) return false;
      if (partialCategory && it.category !== partialCategory) return false;
      if (partialSilhouette && it.silhouette !== partialSilhouette) return false;
      return true;
    });
  }, [hasAtLeastOnePartial, partialQuality, partialCategory, partialSilhouette]);

  const partialPriceHint = useMemo(() => {
    if (partialMatches.length === 0) return null;
    const vals = partialMatches.map((it) => it.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    return min === max
      ? `${formatCoin(min)} Xu`
      : `${formatCoin(min)} – ${formatCoin(max)} Xu`;
  }, [partialMatches]);

  const handleSubmitExact = (e) => {
    e.preventDefault();
    if (!activeSelectedItem) return;
    onAddKnownItem({
      id: `ki-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mode: 'exact',
      quality: activeSelectedItem.quality,
      category: activeSelectedItem.category,
      silhouette: activeSelectedItem.silhouette,
      value: activeSelectedItem.value,
      icon: activeSelectedItem.icon || '',
      count: Math.max(1, Math.floor(Number(exactCount) || 1)),
    });
  };

  const handleSubmitPartial = (e) => {
    e.preventDefault();
    if (!hasAtLeastOnePartial || partialMatches.length === 0) return;
    onAddKnownItem({
      id: `ki-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mode: 'partial',
      quality: partialQuality || null,
      category: partialCategory || null,
      silhouette: partialSilhouette || null,
      count: Math.max(1, Math.floor(Number(partialCount) || 1)),
    });
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <PackagePlus size={16} />
          Vật phẩm đã biết trong hòm
        </h2>
        {knownItems.length > 0 && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={onClearKnownItems}
            title="Xóa toàn bộ vật phẩm đã thêm"
          >
            <RotateCcw size={13} />
            Xóa hết
          </button>
        )}
      </div>

      <div className="pill-group" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={`pill-btn ${mode === 'exact' ? 'active' : ''}`}
          onClick={() => setMode('exact')}
        >
          1. Chọn đúng sản phẩm (100%)
        </button>
        <button
          type="button"
          className={`pill-btn ${mode === 'partial' ? 'active' : ''}`}
          onClick={() => setMode('partial')}
        >
          2. Theo gợi ý (1–3 tiêu chí)
        </button>
      </div>

      {mode === 'exact' ? (
        <form onSubmit={handleSubmitExact}>
          <div className="settings-grid" style={{ marginBottom: 10 }}>
            <div>
              <label className="form-label" htmlFor="ki-ex-q">
                Lọc phẩm chất
              </label>
              <select
                id="ki-ex-q"
                className="select-input"
                value={filterQuality}
                onChange={(e) => setFilterQuality(e.target.value)}
              >
                <option value="ALL">Tất cả</option>
                {QUALITIES.map((q) => (
                  <option key={q} value={q}>
                    Cấp {q}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="form-label" htmlFor="ki-ex-s">
                Lọc kích thước
              </label>
              <select
                id="ki-ex-s"
                className="select-input mono"
                value={filterSilhouette}
                onChange={(e) => setFilterSilhouette(e.target.value)}
              >
                <option value="ALL">Tất cả</option>
                {SILHOUETTES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="ki-ex-c">
              Lọc phân loại
            </label>
            <select
              id="ki-ex-c"
              className="select-input"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
            >
              <option value="ALL">Tất cả phân loại</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="ki-ex-item">
              Chọn sản phẩm ({filteredExactItems.length} mẫu)
            </label>
            <select
              id="ki-ex-item"
              className="select-input"
              value={activeSelectedItem ? activeSelectedItem.id : ''}
              onChange={(e) => setSelectedItemId(Number(e.target.value))}
              disabled={filteredExactItems.length === 0}
            >
              {filteredExactItems.length === 0 ? (
                <option value="">Không có sản phẩm khớp bộ lọc</option>
              ) : (
                filteredExactItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    [{it.quality}] {formatCoin(it.value)} Xu • {it.silhouette} • {it.category}
                  </option>
                ))
              )}
            </select>
          </div>

          {activeSelectedItem && (
            <div
              className="clue-item"
              style={{ marginBottom: 12, background: 'var(--bg-elevated)' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                {activeSelectedItem.icon ? (
                  <img
                    src={activeSelectedItem.icon}
                    alt=""
                    style={{ width: 34, height: 34, objectFit: 'contain', borderRadius: 6 }}
                  />
                ) : (
                  <span
                    className="mono"
                    style={{
                      padding: '4px 8px',
                      borderRadius: 6,
                      background: 'var(--bg-page)',
                      border: '1px solid var(--border-strong)',
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: 'var(--volt)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {formatCoin(activeSelectedItem.value)} Xu
                  </span>
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <QualityBadge quality={activeSelectedItem.quality} />
                    <span className="mono" style={{ fontSize: 12, color: 'var(--cyan)' }}>
                      {activeSelectedItem.silhouette}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--text-secondary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {activeSelectedItem.category}
                  </div>
                </div>
              </div>

              <div style={{ width: 78, flexShrink: 0 }}>
                <label className="form-label" htmlFor="ki-ex-count" style={{ marginBottom: 3 }}>
                  Số lượng
                </label>
                <input
                  id="ki-ex-count"
                  type="number"
                  min={1}
                  max={120}
                  step={1}
                  className="text-input mono"
                  style={{ padding: '6px 8px' }}
                  value={exactCount}
                  onChange={(e) => setExactCount(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={!activeSelectedItem}
          >
            <Plus size={16} />
            Thêm sản phẩm chắc chắn vào hòm
          </button>
        </form>
      ) : (
        <form onSubmit={handleSubmitPartial}>
          <div className="form-hint" style={{ marginTop: 0, marginBottom: 10 }}>
            Chọn ít nhất 1 trong 3 tiêu chí (Phẩm chất, Phân loại, Kích thước). Có thể để trống
            (&ldquo;Bất kỳ&rdquo;) các tiêu chí chưa biết.
          </div>

          <div className="form-group">
            <label className="form-label">Phẩm chất (tùy chọn)</label>
            <div className="pill-group">
              <button
                type="button"
                className={`pill-btn ${partialQuality === '' ? 'active' : ''}`}
                onClick={() => setPartialQuality('')}
              >
                Bất kỳ
              </button>
              {QUALITIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`pill-btn q-${q} ${partialQuality === q ? 'active' : ''}`}
                  onClick={() => setPartialQuality(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="ki-pt-cat">
              Phân loại (tùy chọn)
            </label>
            <select
              id="ki-pt-cat"
              className="select-input"
              value={partialCategory}
              onChange={(e) => setPartialCategory(e.target.value)}
            >
              <option value="">Bất kỳ phân loại</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="settings-grid">
            <div className="form-group">
              <label className="form-label" htmlFor="ki-pt-sil">
                Kích thước (tùy chọn)
              </label>
              <select
                id="ki-pt-sil"
                className="select-input mono"
                value={partialSilhouette}
                onChange={(e) => setPartialSilhouette(e.target.value)}
              >
                <option value="">Bất kỳ kích thước</option>
                {SILHOUETTES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="ki-pt-count">
                Số lượng
              </label>
              <input
                id="ki-pt-count"
                type="number"
                min={1}
                max={120}
                step={1}
                className="text-input mono"
                value={partialCount}
                onChange={(e) => setPartialCount(e.target.value)}
                required
              />
            </div>
          </div>

          <div
            className="form-hint"
            style={{
              marginTop: -4,
              marginBottom: 10,
              color:
                !hasAtLeastOnePartial || partialMatches.length === 0
                  ? 'var(--danger)'
                  : 'var(--text-secondary)',
            }}
          >
            {!hasAtLeastOnePartial
              ? 'Vui lòng chọn tối thiểu 1 trong 3 tiêu chí ở trên.'
              : partialMatches.length === 0
                ? 'Không có vật phẩm nào trong bet.json khớp tổ hợp tiêu chí này.'
                : `Khớp ${partialMatches.length} mẫu trong bet.json (${partialPriceHint}).`}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={!hasAtLeastOnePartial || partialMatches.length === 0}
          >
            <Plus size={16} />
            Thêm gợi ý vật phẩm vào hòm
          </button>
        </form>
      )}

      <div style={{ marginTop: 16 }}>
        <div className="form-label" style={{ marginBottom: 8 }}>
          Vật phẩm đã thêm ({knownItems.length})
        </div>
        {knownItems.length === 0 ? (
          <div className="empty-state">
            Chưa thêm vật phẩm nào. Dùng chế độ 1 nếu biết chính xác món đồ, hoặc chế độ 2 nếu mới
            biết 1–3 đặc điểm.
          </div>
        ) : (
          <div className="clue-list">
            {knownItems.map((item) => {
              const isExact = item.mode === 'exact';
              return (
                <div key={item.id} className="clue-item">
                  <div className="clue-item-main">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span
                        className="clue-item-tag"
                        style={{ color: isExact ? 'var(--volt)' : 'var(--cyan)' }}
                      >
                        {isExact ? 'Chắc chắn 100%' : 'Theo gợi ý'}
                      </span>
                      {item.quality && <QualityBadge quality={item.quality} />}
                      {item.silhouette && (
                        <span className="mono" style={{ fontSize: 12, color: 'var(--cyan)' }}>
                          {item.silhouette}
                        </span>
                      )}
                      {isExact &&
                        (item.icon ? (
                          <img
                            src={item.icon}
                            alt=""
                            style={{ width: 20, height: 20, objectFit: 'contain' }}
                          />
                        ) : (
                          <span
                            className="mono"
                            style={{ fontSize: 12, fontWeight: 700, color: 'var(--volt)' }}
                          >
                            {formatCoin(item.value)} Xu
                          </span>
                        ))}
                      <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>
                        ×{item.count}
                      </span>
                    </div>
                    <span className="clue-item-text">
                      {item.category || 'Phân loại bất kỳ'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost-danger"
                    onClick={() => onRemoveKnownItem(item.id)}
                    aria-label="Xóa vật phẩm"
                    title="Xóa vật phẩm"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
