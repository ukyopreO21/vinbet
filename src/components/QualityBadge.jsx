const QUALITY_STYLES = {
    Z: "text-q-z bg-q-z-bg border-q-z-border",
    S: "text-q-s bg-q-s-bg border-q-s-border",
    A: "text-q-a bg-q-a-bg border-q-a-border",
    B: "text-q-b bg-q-b-bg border-q-b-border",
    C: "text-q-c bg-q-c-bg border-q-c-border",
};

export default function QualityBadge({ quality }) {
    return (
        <span
            className={`inline-flex items-center justify-center min-w-6 h-5.5 px-1.75 rounded-md font-mono tabular-nums text-xs font-bold border ${
                QUALITY_STYLES[quality] || "border-transparent"
            }`}>
            {quality}
        </span>
    );
}
