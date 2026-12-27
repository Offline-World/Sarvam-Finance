"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";

export interface Column {
  /** Under the chart and in its table: "14:32". */
  label: string;
  /** Null when there was nothing to measure, which isn't the same as zero. */
  value: number | null;
}

const PLOT_HEIGHT = 132;

/** The next round number up, so the line at the top has a clean label. */
export function roundUp(value: number): number {
  if (value <= 0) return 1;
  const unit = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 4, 5, 10].find((step) => step * unit >= value - 1e-9) ?? 10) * unit;
}

/** One series of columns on a black board. Point at it, or use the arrow keys, to read any column. */
export function Columns({ title, about, data, format, say, empty }: {
  title: string;
  about: string;
  data: Column[];
  format: (value: number) => string;
  /** One value with its unit: "5 views". */
  say: (value: number) => string;
  /** Shown instead of a flat line when there is nothing to draw. */
  empty: string;
}) {
  const id = useId();
  // By label, so it stays on the same minute while the chart moves along.
  const [picked, setPicked] = useState<string | null>(null);
  const values = data.map(({ value }) => value ?? 0);
  const top = roundUp(Math.max(...values));
  const blank = values.every((value) => value === 0);
  const at = blank ? -1 : data.findIndex(({ label }) => label === picked);
  const read = (column: Column) => (column.value === null ? "None" : say(column.value));

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const i = Math.floor(((event.clientX - left) / width) * data.length);
    setPicked(data[Math.min(data.length - 1, Math.max(0, i))].label);
  };
  const move = (event: KeyboardEvent) => {
    const from = at < 0 ? data.length - 1 : at;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: data.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setPicked(data[Math.min(data.length - 1, Math.max(0, to))].label);
  };

  const slot = 100 / data.length;
  const share = data.length > 30 ? 0.7 : 0.5;
  return (
    <figure className="status-chart">
      <figcaption>
        <h2 id={id}>{title}</h2>
        <p>{about}</p>
      </figcaption>
      <p className="status-reading" aria-live="polite">
        {at >= 0 && (
          <>
            <b>{read(data[at])}</b>, {data[at].label}
          </>
        )}
      </p>
      {blank ? (
        <p className="status-empty" style={{ height: PLOT_HEIGHT }}>{empty}</p>
      ) : (
        <div className="status-plot" style={{ height: PLOT_HEIGHT }}>
          <div className="status-scale" aria-hidden="true">
            <span>{format(top)}</span>
            <span>0</span>
          </div>
          <div
            className="status-marks"
            tabIndex={0}
            role="group"
            aria-labelledby={id}
            aria-roledescription="chart, use the left and right arrow keys"
            onPointerMove={point}
            onPointerDown={point}
            onPointerLeave={() => setPicked(null)}
            onKeyDown={move}
            onBlur={() => setPicked(null)}
          >
            <svg width="100%" height={PLOT_HEIGHT} aria-hidden="true">
              <line x1="0" x2="100%" y1="0.5" y2="0.5" />
              <line x1="0" x2="100%" y1={PLOT_HEIGHT / 2} y2={PLOT_HEIGHT / 2} />
              <line className="status-floor" x1="0" x2="100%" y1={PLOT_HEIGHT - 0.5} y2={PLOT_HEIGHT - 0.5} />
              {data.map(({ label, value }, i) => {
                if (!value) return null;
                const height = Math.max(2, (value / top) * (PLOT_HEIGHT - 1));
                return (
                  <rect
                    key={label}
                    data-picked={i === at || undefined}
                    x={`${(i + (1 - share) / 2) * slot}%`}
                    width={`${share * slot}%`}
                    y={PLOT_HEIGHT - 1 - height}
                    height={height}
                  />
                );
              })}
              {at >= 0 && <line className="status-cross" x1={`${(at + 0.5) * slot}%`} x2={`${(at + 0.5) * slot}%`} y1="0" y2={PLOT_HEIGHT} />}
            </svg>
          </div>
          <div className="status-ends" aria-hidden="true">
            <span>{data[0].label}</span>
            <span>{data[Math.floor(data.length / 2)].label}</span>
            <span>{data[data.length - 1].label}</span>
          </div>
        </div>
      )}
      <details>
        <summary>Show as a table</summary>
        <div className="status-scroll" tabIndex={0} role="region" aria-label={`${title}, as a table`}>
          <table>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">{title}</th>
              </tr>
            </thead>
            <tbody>
              {data.toReversed().map((column) => (
                <tr key={column.label}>
                  <th scope="row">{column.label}</th>
                  <td>{read(column)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
