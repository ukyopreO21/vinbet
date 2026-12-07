export default function QualityBadge({ quality }) {
  return <span className={`q-badge q-${quality}`}>{quality}</span>;
}
