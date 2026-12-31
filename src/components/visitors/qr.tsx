import QRCode from 'qrcode';

/** A QR code as one drawing, sharp at every size and on paper. */
export function Qr({
  text,
  label,
  className,
}: {
  text: string;
  label: string;
  className?: string;
}) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const path = Array.from(modules.data)
    .map((dark, index) =>
      dark ? `M${index % modules.size} ${Math.floor(index / modules.size)}h1v1h-1z` : '',
    )
    .join('');
  // Scanners need an empty edge of four modules.
  const size = modules.size + 8;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`-4 -4 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <path d={path} className="fill-navy" />
    </svg>
  );
}
