import React from 'react';

/**
 * Pure SVG Confidence Semi-Circular Arc Gauge (no external libraries).
 * Follows the 3-color restraint system with tabular-nums.
 */
export interface ConfidenceArcGaugeProps {
  confidence: number;
  status: 'EDIBLE' | 'CAUTION' | 'TOXIC';
  size?: number;
  locale?: 'ko' | 'en';
}

export const ConfidenceArcGauge: React.FC<ConfidenceArcGaugeProps> = ({
  confidence,
  status,
  size = 84,
  locale = 'ko',
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(confidence) || 0)));
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = Math.PI * radius; // 180deg semi-circle
  const dashOffset = circumference * (1 - clamped / 100);

  const strokeColor =
    status === 'TOXIC'
      ? 'var(--safe-toxic)'
      : status === 'CAUTION'
      ? 'var(--safe-caution)'
      : 'var(--accent)';

  return (
    <div className="inline-flex flex-col items-center shrink-0" aria-label={`신뢰도 ${clamped}%`}>
      <svg
        width={size}
        height={size * 0.62}
        viewBox={`0 0 ${size} ${size * 0.62}`}
        className="overflow-visible"
      >
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke="var(--border-hairline)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 320ms ease' }}
        />
        <text
          x={cx}
          y={cy - 2}
          textAnchor="middle"
          fill="var(--text-primary)"
          fontSize="15"
          fontWeight="500"
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {clamped}%
        </text>
      </svg>
      <span className="text-[10px] text-[var(--text-secondary)] -mt-1">
        {locale === 'en' ? 'Match' : '일치도'}
      </span>
    </div>
  );
};

/**
 * Pure SVG Safety Grade Donut Chart (Edible / Caution / Toxic).
 * Uses restrained semantic tones + luminance differences and tabular-nums.
 */
export interface SafetyDonutChartProps {
  edible: number;
  caution: number;
  toxic: number;
  locale?: 'ko' | 'en';
  onSelectStatus?: (status: 'EDIBLE' | 'CAUTION' | 'TOXIC') => void;
}

export const SafetyDonutChart: React.FC<SafetyDonutChartProps> = ({
  edible,
  caution,
  toxic,
  locale = 'ko',
  onSelectStatus,
}) => {
  const total = edible + caution + toxic;
  const size = 108;
  const strokeWidth = 13;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const segments: Array<{
    key: 'EDIBLE' | 'CAUTION' | 'TOXIC';
    symbol: string;
    label: string;
    count: number;
    pct: number;
    color: string;
  }> = [
    {
      key: 'EDIBLE',
      symbol: '○',
      label: locale === 'en' ? 'Edible' : '식용',
      count: edible,
      pct: total > 0 ? Math.round((edible / total) * 100) : 0,
      color: 'var(--accent)',
    },
    {
      key: 'CAUTION',
      symbol: '△',
      label: locale === 'en' ? 'Caution' : '주의',
      count: caution,
      pct: total > 0 ? Math.round((caution / total) * 100) : 0,
      color: 'var(--safe-caution)',
    },
    {
      key: 'TOXIC',
      symbol: '✕',
      label: locale === 'en' ? 'Toxic' : '독성',
      count: toxic,
      pct: total > 0 ? Math.max(0, 100 - Math.round((edible / total) * 100) - Math.round((caution / total) * 100)) : 0,
      color: 'var(--safe-toxic)',
    },
  ];

  let cumulativeFraction = 0;

  return (
    <div className="flex items-center gap-3.5 sm:gap-5 py-2 overflow-hidden">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border-hairline)"
            strokeWidth={strokeWidth}
          />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.count <= 0) return null;
              const fraction = seg.count / total;
              const dashLength = fraction * circumference;
              const dashGap = circumference - dashLength;
              const rotation = cumulativeFraction * 360 - 90;
              cumulativeFraction += fraction;

              return (
                <circle
                  key={seg.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dashLength} ${dashGap}`}
                  transform={`rotate(${rotation} ${size / 2} ${size / 2})`}
                  style={{ cursor: onSelectStatus ? 'pointer' : 'default' }}
                  onClick={() => onSelectStatus?.(seg.key)}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[10px] text-[var(--text-secondary)]">
            {locale === 'en' ? 'Total' : '전체'}
          </span>
          <span className="text-lg tabular-nums text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
            {total}
          </span>
        </div>
      </div>

      <div className="flex-1 flex flex-col divide-y divide-[var(--border-hairline)] min-w-0">
        {segments.map((seg) => (
          <button
            key={seg.key}
            type="button"
            disabled={!onSelectStatus || seg.count === 0}
            onClick={() => onSelectStatus?.(seg.key)}
            className="w-full py-2 flex items-center justify-between gap-2 text-left text-xs disabled:cursor-default hover:opacity-80 transition"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: seg.color }}
              />
              <span className="text-[var(--text-primary)] truncate">
                {seg.symbol} {seg.label}
              </span>
            </span>
            <span className="tabular-nums text-[var(--text-secondary)] shrink-0 whitespace-nowrap">
              <span className="text-[var(--text-primary)]">
                {seg.count}{locale === 'en' ? '' : '건'}
              </span>
              <span className="ml-1 text-[11px]">{seg.pct}%</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

/**
 * Pure SVG 12-Month Interactive Record Trend Chart (Jan–Dec).
 * Clean hairline grid + single accent #1699B8 bars, 360px safe, tabular-nums.
 * Tapping any month bar/label triggers onSelectMonth(month).
 */
export interface MonthlyTrendPoint {
  month: number;
  label: string;
  count: number;
}

export interface MonthlyTrendChartProps {
  points: MonthlyTrendPoint[];
  onSelectMonth?: (month: number) => void;
}

export const MonthlyTrendChart: React.FC<MonthlyTrendChartProps> = ({
  points,
  onSelectMonth,
}) => {
  const width = 360;
  const height = 122;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 20;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(1, ...points.map((p) => p.count));
  const colW = points.length > 0 ? plotW / points.length : plotW;
  const barW = Math.min(16, Math.max(8, colW * 0.52));

  return (
    <div className="w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label="1~12월 월별 기록 추이"
      >
        {/* Horizontal hairlines */}
        {[0, 0.5, 1].map((ratio, idx) => {
          const y = padTop + plotH * ratio;
          return (
            <line
              key={idx}
              x1={padLeft}
              y1={y}
              x2={width - padRight}
              y2={y}
              stroke="var(--border-hairline)"
              strokeWidth="1"
            />
          );
        })}

        {/* 12 Interactive Month Columns */}
        {points.map((p, idx) => {
          const cx = padLeft + colW * idx + colW / 2;
          const barH = p.count > 0 ? Math.max(4, (p.count / maxVal) * plotH) : 2;
          const barX = cx - barW / 2;
          const barY = padTop + plotH - barH;
          const clickable = Boolean(onSelectMonth);

          return (
            <g
              key={p.month}
              role={clickable ? 'button' : undefined}
              tabIndex={clickable ? 0 : undefined}
              aria-label={`${p.month}월 기록 ${p.count}건 보기`}
              style={{ cursor: clickable ? 'pointer' : 'default' }}
              onClick={() => onSelectMonth?.(p.month)}
              onKeyDown={(e) => {
                if (clickable && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onSelectMonth?.(p.month);
                }
              }}
            >
              {/* Full-column invisible touch hit area */}
              <rect
                x={padLeft + colW * idx}
                y={0}
                width={colW}
                height={height}
                fill="transparent"
              />
              {/* Bar */}
              <rect
                x={barX}
                y={barY}
                width={barW}
                height={barH}
                rx={2}
                fill={p.count > 0 ? 'var(--accent)' : 'var(--border-hairline)'}
              />
              {/* Count label above non-zero bars */}
              {p.count > 0 && (
                <text
                  x={cx}
                  y={barY - 5}
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="9.5"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {p.count}
                </text>
              )}
              {/* Month axis label */}
              <text
                x={cx}
                y={height - 6}
                textAnchor="middle"
                fill={p.count > 0 ? 'var(--text-primary)' : 'var(--text-secondary)'}
                fontSize="9.5"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
