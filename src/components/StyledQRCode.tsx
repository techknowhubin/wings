import { useEffect, useRef } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';

interface StyledQRCodeProps {
  id: string;
  value: string;
  size?: number;
  gradientFrom?: string;
  gradientTo?: string;
  className?: string;
  style?: React.CSSProperties;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function StyledQRCode({
  id,
  value,
  size = 512,
  gradientFrom = '#D7FB64',
  gradientTo = '#8CEE4E',
  className,
  style,
}: StyledQRCodeProps) {
  const outCanvasRef = useRef<HTMLCanvasElement>(null);
  const srcCanvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const outCanvas = outCanvasRef.current;
    const srcCanvas = srcCanvasRef.current;
    const svgEl = svgRef.current;
    if (!outCanvas || !srcCanvas || !svgEl) return;

    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;

    // Extract exact QR module grid size N from QRCodeSVG viewBox ("0 0 N N")
    const vb = svgEl.getAttribute('viewBox') || '';
    const parts = vb.trim().split(/\s+/);
    const modules = parts.length === 4 ? parseInt(parts[2], 10) : 33;
    const n = Number.isFinite(modules) && modules > 14 ? modules : 33;
    const cell = size / n;

    ctx.clearRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(srcCanvas, 0, 0, size, size);

    // Replace the 3 7x7 finder eyes with rounded-corner outer rings & inner squares
    const eyes: Array<[number, number]> = [
      [0, 0],
      [n - 7, 0],
      [0, n - 7],
    ];

    for (const [mx, my] of eyes) {
      const ex = mx * cell;
      const ey = my * cell;
      const eyeSize = 7 * cell;

      // Clear sharp square eye (with tiny margin to prevent anti-aliased edge artifacts)
      ctx.clearRect(ex - 0.5, ey - 0.5, eyeSize + 1, eyeSize + 1);

      // Outer 7x7 rounded ring (stroke width = 1 module)
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = cell;
      roundedRectPath(
        ctx,
        ex + cell * 0.5,
        ey + cell * 0.5,
        6 * cell,
        6 * cell,
        cell * 1.45
      );
      ctx.stroke();

      // Inner 3x3 rounded square
      ctx.fillStyle = '#000000';
      roundedRectPath(
        ctx,
        ex + 2 * cell,
        ey + 2 * cell,
        3 * cell,
        3 * cell,
        cell * 0.75
      );
      ctx.fill();
    }

    // Apply dual-color linear gradient over all QR modules & rounded eyes
    ctx.globalCompositeOperation = 'source-in';
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, gradientFrom);
    grad.addColorStop(1, gradientTo);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'source-over';
  }, [value, size, gradientFrom, gradientTo]);

  return (
    <>
      <canvas
        ref={outCanvasRef}
        id={id}
        width={size}
        height={size}
        className={className}
        style={style}
      />
      {/* Hidden source QR renderers for exact module count & matrix */}
      <div className="hidden" aria-hidden="true">
        <QRCodeCanvas
          ref={srcCanvasRef}
          value={value}
          size={size}
          bgColor="transparent"
          fgColor="#000000"
          level="H"
          includeMargin={false}
        />
        <QRCodeSVG
          ref={svgRef}
          value={value}
          size={size}
          level="H"
          includeMargin={false}
        />
      </div>
    </>
  );
}
