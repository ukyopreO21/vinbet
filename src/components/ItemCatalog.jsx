import { useMemo, useState } from 'react';
import { PackageSearch } from 'lucide-react';
import {
  ALL_ITEMS,
  AREAS,
  CATEGORIES,
  QUALITIES,
  SILHOUETTES,
  formatCoin,
} from '../data/items.js';
import QualityBadge from './QualityBadge.jsx';

export default function ItemCatalog() {
  const [qualityFilter, setQualityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [areaFilter, setAreaFilter] = useState('ALL');
  const [silhouetteFilter, setSilhouetteFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('value_desc');

  const filtered = useMemo(() => {
    const list = ALL_ITEMS.filter((item) => {
      if (qualityFilter !== 'ALL' && item.quality !== qualityFilter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (areaFilter !== 'ALL' && item.area !== Number(areaFilter)) return false;
      if (silhouetteFilter !== 'ALL' && item.silhouette !== silhouetteFilter) return false;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'value_desc') return b.value - a.value;
      if (sortBy === 'value_asc') return a.value - b.value;
      if (sortBy === 'area_desc') return b.area - a.area || b.value - a.value;
      return a.area - b.area || b.value - a.value;
    });

    return list;
  }, [qualityFilter, categoryFilter, areaFilter, silhouetteFilter, sortBy]);

  return (
    <div className="panel">
      <div className="panel-header">
        <h2 className="panel-title">
          <PackageSearch size={16} />
          Kho dữ liệu vật phẩm từ bet.json ({filtered.length}/{ALL_ITEMS.length} món)
        </h2>
      </div>

      <div className="catalog-filters">
        <div>
          <label className="form-label" htmlFor="cat-q">
            Phẩm chất
          </label>
          <select
            id="cat-q"
            className="select-input"
            value={qualityFilter}
            onChange={(e) => setQualityFilter(e.target.value)}
          >
            <option value="ALL">Tất cả (5 phẩm chất)</option>
            {QUALITIES.map((q) => (
              <option key={q} value={q}>
                Cấp {q}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label" htmlFor="cat-c">
            Phân loại
          </label>
          <select
            id="cat-c"
            className="select-input"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="ALL">Tất cả (6 phân loại)</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label" htmlFor="cat-a">
            Số ô chiếm dụng
          </label>
          <select
            id="cat-a"
            className="select-input"
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
          >
            <option value="ALL">Tất cả diện tích</option>
            {AREAS.map((a) => (
              <option key={a} value={a}>
                {a} ô
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label" htmlFor="cat-sil">
            Kích thước (ngang × dọc)
          </label>
          <select
            id="cat-sil"
            className="select-input"
            value={silhouetteFilter}
            onChange={(e) => setSilhouetteFilter(e.target.value)}
          >
            <option value="ALL">Tất cả kích thước</option>
            {SILHOUETTES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label" htmlFor="cat-s">
            Sắp xếp
          </label>
          <select
            id="cat-s"
            className="select-input"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="value_desc">Giá trị: Cao → Thấp</option>
            <option value="value_asc">Giá trị: Thấp → Cao</option>
            <option value="area_desc">Số ô: Lớn → Nhỏ</option>
            <option value="area_asc">Số ô: Nhỏ → Lớn</option>
          </select>
        </div>
      </div>

      <div className="catalog-grid">
        {filtered.map((item) => (
          <div key={item.id} className="catalog-card">
            <div className="catalog-card-top">
              <QualityBadge quality={item.quality} />
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {item.silhouette} ({item.area} ô)
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {item.icon ? (
                <img
                  src={item.icon}
                  alt=""
                  style={{ width: 38, height: 38, objectFit: 'contain', borderRadius: 6 }}
                />
              ) : (
                <div
                  className="shape-mini"
                  style={{
                    gridTemplateColumns: `repeat(${item.width}, 8px)`,
                    gridTemplateRows: `repeat(${item.height}, 8px)`,
                  }}
                >
                  {Array.from({ length: item.area }, (_, i) => (
                    <span key={i} className="shape-mini-cell" />
                  ))}
                </div>
              )}

              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 500 }}>
                  {item.category}
                </div>
                <div className="mono" style={{ fontSize: 15.5, fontWeight: 700 }}>
                  {formatCoin(item.value)}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
