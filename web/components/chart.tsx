/**
 * The parts of the two charts, in plain HTML and CSS. A chart is `width` units wide and grows with its column. Every
 * position and size below is in those units; `--u` is the length of one unit on the screen.
 */
import type { CSSProperties, ReactNode } from "react";

const units = (n: number) => `calc(var(--u) * ${Math.round(n * 100) / 100})`;

type ChartProps = { width: number; height: number; label: string; className?: string; children: ReactNode };

/** The box of a chart. Screen readers get the label instead of the parts. */
export function Chart({ width, height, label, className = "", children }: ChartProps) {
  const size = { "--u": `calc(100cqw / ${width})`, height: units(height) } as CSSProperties;
  return (
    // The lines and dots are backgrounds. Windows' high contrast mode and printers leave those out unless we ask.
    <div
      role="img"
      aria-label={label}
      className={`@container break-inside-avoid bg-surface forced-color-adjust-none [print-color-adjust:exact] ${className}`}
    >
      <div className="relative overflow-clip tabular-nums" style={size}>
        {children}
      </div>
    </div>
  );
}

/** A filled rectangle. */
export function Area({ x, y, width, height, className }: { x: number; y: number; width: number; height: number; className: string }) {
  return <span className={`absolute ${className}`} style={{ left: units(x), top: units(y), width: units(width), height: units(height) }} />;
}

type LineProps = { x1: number; y1: number; x2: number; y2: number; thickness?: number; className: string };

/** A straight line in any direction. It sticks out by half its thickness at both ends, so two lines make a closed corner. */
export function Line({ x1, y1, x2, y2, thickness = 1, className }: LineProps) {
  const half = `${thickness / 2}px`;
  const style = {
    left: `calc(${units(x1)} - ${half})`,
    top: `calc(${units(y1)} - ${half})`,
    width: `calc(${units(Math.hypot(x2 - x1, y2 - y1))} + ${thickness}px)`,
    height: `${thickness}px`,
    transformOrigin: `${half} ${half}`,
    rotate: `${(Math.atan2(y2 - y1, x2 - x1) * (180 / Math.PI)).toFixed(3)}deg`,
  };
  return <span className={`absolute ${className}`} style={style} />;
}

/** A dot with an edge in the colour of the panel, which keeps it apart from the lines. */
export function Dot({ x, y, size, className }: { x: number; y: number; size: number; className: string }) {
  const style = { left: units(x), top: units(y), width: units(size), height: units(size), borderWidth: units(2) };
  return <span className={`absolute -translate-1/2 rounded-full border-surface ${className}`} style={style} />;
}

const ALIGN = { start: "", middle: "-translate-x-1/2", end: "-translate-x-full" };

type TextProps = { x: number; y: number; align?: keyof typeof ALIGN; className?: string; children: ReactNode };

/** One line of text. `y` is its middle; `align` says which part of the text is at `x`. */
export function Text({ x, y, align = "start", className = "text-muted", children }: TextProps) {
  return (
    <span className={`absolute -translate-y-1/2 leading-none whitespace-nowrap ${ALIGN[align]} ${className}`} style={{ left: units(x), top: units(y), fontSize: units(13) }}>
      {children}
    </span>
  );
}
