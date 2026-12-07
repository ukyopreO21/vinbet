import { useState } from 'react';
import { Plus, Trash2, Sparkles, RotateCcw } from 'lucide-react';
import { AREAS, CATEGORIES, QUALITIES, formatCoin } from '../data/items.js';
import {
  CLUE_TYPES,
  CLUE_TYPE_MAP,
  createDefaultDraft,
  formatClueText,
} from '../solver/clues.js';

export default function ClueBuilder({ clues, onAddClue, onRemoveClue, onClearClues }) {
  const [draft, setDraft] = useState(() => createDefaultDraft('highest_quality'));
  const selectedType = CLUE_TYPE_MAP[draft.type] || CLUE_TYPES[0];
  const params = selectedType.params;

  const handleTypeChange = (nextType) => {
    setDraft((prev) => ({
      ...prev,
      type: nextType,
    }));
  };

  const handleAvgChange = (raw) => {
    // Allow empty string while typing, or numbers with at most 2 decimal places
    if (raw === '' || /^\d*(\.\d{0,2})?$/.test(raw)) {
      setDraft((d) => ({ ...d, avgValue: raw }));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: draft.type,
    };
    if (params.includes('quality')) payload.quality = draft.quality;
    if (params.includes('category')) payload.category = draft.category;
    if (params.includes('area')) payload.area = Number(draft.area);
    if (params.includes('count')) payload.count = Math.max(0, Math.floor(Number(draft.count) || 0));
    if (params.includes('value')) payload.value = Math.max(0, Math.round(Number(draft.value) || 0));
    if (params.includes('areaValue'))
      payload.areaValue = Math.max(0, Math.floor(Number(draft.areaValue) || 0));
    if (params.includes('avgValue')) {
      const parsed = Math.max(0, Number(draft.avgValue) || 0);
      payload.avgValue = Math.round(parsed * 100) / 100;
    }

    onAddClue(payload);
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <Sparkles size={16} />
          Gợi ý hòm đồ (Clues)
        </h2>
        {clues.length > 0 && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={onClearClues}
            title="Xóa toàn bộ gợi ý"
          >
            <RotateCcw size={13} />
            Xóa hết
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label className="form-label" htmlFor="clue-type-select">
            Loại gợi ý ({CLUE_TYPES.length} loại hiện có)
          </label>
          <select
            id="clue-type-select"
            className="select-input"
            value={draft.type}
            onChange={(e) => handleTypeChange(e.target.value)}
          >
            {CLUE_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <div className="form-hint">{selectedType.description}</div>
        </div>

        {params.includes('quality') && (
          <div className="form-group">
            <label className="form-label">Chọn phẩm chất (X)</label>
            <div className="pill-group">
              {QUALITIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`pill-btn q-${q} ${draft.quality === q ? 'active' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, quality: q }))}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {params.includes('category') && (
          <div className="form-group">
            <label className="form-label" htmlFor="clue-category-select">
              Chọn phân loại (X)
            </label>
            <select
              id="clue-category-select"
              className="select-input"
              value={draft.category}
              onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}

        {params.includes('area') && (
          <div className="form-group">
            <label className="form-label">Chọn số ô chiếm dụng (X)</label>
            <div className="pill-group">
              {AREAS.map((a) => (
                <button
                  key={a}
                  type="button"
                  className={`pill-btn mono ${draft.area === a ? 'active' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, area: a }))}
                >
                  {a} ô
                </button>
              ))}
            </div>
          </div>
        )}

        {params.includes('count') && (
          <div className="form-group">
            <label className="form-label" htmlFor="clue-count-input">
              Số lượng món đồ (X)
            </label>
            <input
              id="clue-count-input"
              type="number"
              min={0}
              max={120}
              step={1}
              className="text-input mono"
              value={draft.count}
              onChange={(e) => setDraft((d) => ({ ...d, count: e.target.value }))}
              required
            />
          </div>
        )}

        {params.includes('areaValue') && (
          <div className="form-group">
            <label className="form-label" htmlFor="clue-areaval-input">
              Tổng số ô chiếm dụng (X)
            </label>
            <input
              id="clue-areaval-input"
              type="number"
              min={0}
              max={120}
              step={1}
              className="text-input mono"
              value={draft.areaValue}
              onChange={(e) => setDraft((d) => ({ ...d, areaValue: e.target.value }))}
              required
            />
          </div>
        )}

        {params.includes('value') && (
          <div className="form-group">
            <label className="form-label" htmlFor="clue-val-input">
              Tổng giá trị (X)
            </label>
            <input
              id="clue-val-input"
              type="number"
              min={0}
              step={1}
              className="text-input mono"
              value={draft.value}
              onChange={(e) => setDraft((d) => ({ ...d, value: e.target.value }))}
              required
            />
            <div className="form-hint mono">Hiển thị: {formatCoin(Number(draft.value) || 0)}</div>
          </div>
        )}

        {params.includes('avgValue') && (
          <div className="form-group">
            <label className="form-label" htmlFor="clue-avg-input">
              Giá trị trung bình (X — tối đa 2 chữ số thập phân)
            </label>
            <input
              id="clue-avg-input"
              type="number"
              min={0}
              step="0.01"
              className="text-input mono"
              value={draft.avgValue}
              onChange={(e) => handleAvgChange(e.target.value)}
              required
            />
            <div className="form-hint mono">
              Hiển thị:{' '}
              {new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(
                Number(draft.avgValue) || 0
              )}
            </div>
          </div>
        )}

        <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 4 }}>
          <Plus size={16} />
          Thêm gợi ý vào hòm
        </button>
      </form>

      <div style={{ marginTop: 18 }}>
        <div className="form-label" style={{ marginBottom: 8 }}>
          Danh sách gợi ý đang áp dụng ({clues.length})
        </div>
        {clues.length === 0 ? (
          <div className="empty-state">
            Chưa có gợi ý nào. Hãy chọn loại gợi ý ở trên và nhập thông tin bạn nhận được trong
            game.
          </div>
        ) : (
          <div className="clue-list">
            {clues.map((clue) => (
              <div key={clue.id} className="clue-item">
                <div className="clue-item-main">
                  <span className="clue-item-tag">
                    {CLUE_TYPE_MAP[clue.type]?.shortLabel || clue.type}
                  </span>
                  <span className="clue-item-text">{formatClueText(clue)}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost-danger"
                  onClick={() => onRemoveClue(clue.id)}
                  aria-label="Xóa gợi ý"
                  title="Xóa gợi ý"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
