export const styles = `
.liyan-scicomp{container-type:inline-size;display:flex;flex-direction:column;min-height:0;min-width:0;height:100%;background:var(--background);color:var(--foreground);font-size:var(--ui-text-sm)}
.liyan-scicomp *{box-sizing:border-box}
.liyan-scicomp header{padding:16px;border-bottom:1px solid var(--border);display:grid;gap:10px}
.liyan-scicomp h2{font-size:var(--ui-text-lg);font-weight:600;margin:0;letter-spacing:-0.01em}
.liyan-scicomp h3{margin:0;font-size:var(--ui-text-sm);font-weight:600}
.liyan-scicomp h4{margin:0;font-size:var(--ui-text-sm);font-weight:600;overflow-wrap:anywhere}
.liyan-scicomp p{margin:0;line-height:var(--ui-leading-base)}
.liyan-scicomp .scicomp-muted{color:var(--muted-foreground)}
.liyan-scicomp .scicomp-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
.liyan-scicomp .scicomp-num{font-variant-numeric:tabular-nums}
.liyan-scicomp .scicomp-header-top{display:grid;gap:6px}
.liyan-scicomp .scicomp-isolation{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:6px;border:1px solid var(--border);background:color-mix(in srgb,var(--accent) 45%,var(--card));color:var(--muted-foreground);font-size:var(--ui-text-xs);line-height:1.4}
.liyan-scicomp label{display:grid;gap:4px;font-size:var(--ui-text-xs);color:var(--muted-foreground)}
.liyan-scicomp .scicomp-connection{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end}
.liyan-scicomp .scicomp-identity-bar{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--card)}
.liyan-scicomp .scicomp-identity-name{font-weight:600;color:var(--foreground)}
.liyan-scicomp .scicomp-identity-time{margin-left:auto;font-size:var(--ui-text-xs);color:var(--muted-foreground);font-variant-numeric:tabular-nums}
.liyan-scicomp .scicomp-workspaces{display:flex;flex-wrap:wrap;gap:6px;align-items:center;width:100%}
.liyan-scicomp .scicomp-scroll{overflow:auto;min-height:0;flex:1;padding:16px;display:grid;gap:14px;align-content:start}
.liyan-scicomp .scicomp-chip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--border);border-radius:999px;padding:2px 9px;font-size:var(--ui-text-xs);line-height:1.5;font-variant-numeric:tabular-nums;background:var(--background);color:var(--foreground);white-space:nowrap}
.liyan-scicomp .scicomp-chip[data-tone="ok"]{border-color:#a7d7b8;background:#f2fbf5;color:#146c37}
.liyan-scicomp .scicomp-chip[data-tone="busy"]{border-color:#93c5fd;background:#eff6ff;color:#1d4ed8}
.liyan-scicomp .scicomp-chip[data-tone="warn"]{border-color:#e7d3a3;background:#fdf8ec;color:#7a5a10}
.liyan-scicomp .scicomp-chip[data-tone="fault"]{border-color:#efb4b4;background:#fdf2f2;color:#9b1c1c}
.liyan-scicomp .scicomp-chip[data-tone="neutral"]{border-color:var(--border);background:var(--accent);color:var(--muted-foreground)}
.liyan-scicomp .scicomp-kpi-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.liyan-scicomp .scicomp-kpi-card{border:1px solid var(--border);border-radius:8px;padding:10px 12px;background:var(--card);display:grid;gap:4px;min-width:0}
.liyan-scicomp .scicomp-kpi-label{font-size:var(--ui-text-2xs);color:var(--muted-foreground);text-transform:none}
.liyan-scicomp .scicomp-kpi-value{font-size:var(--ui-text-base);font-weight:600;font-variant-numeric:tabular-nums;line-height:1.25;overflow-wrap:anywhere}
.liyan-scicomp .scicomp-kpi-sub{font-size:var(--ui-text-2xs);color:var(--muted-foreground);font-variant-numeric:tabular-nums}
.liyan-scicomp .scicomp-section{display:grid;gap:10px;min-width:0}
.liyan-scicomp .scicomp-section-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
.liyan-scicomp .scicomp-card{min-width:0;border:1px solid var(--border);border-radius:8px;padding:12px;display:grid;gap:10px;align-content:start;background:var(--card)}
.liyan-scicomp .scicomp-cluster-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.liyan-scicomp .scicomp-cluster-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
.liyan-scicomp .scicomp-metrics-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.liyan-scicomp .scicomp-metric-cell{display:grid;gap:2px;min-width:0}
.liyan-scicomp .scicomp-metric-cell dt{font-size:var(--ui-text-2xs);color:var(--muted-foreground)}
.liyan-scicomp .scicomp-metric-cell dd{margin:0;font-size:var(--ui-text-xs);font-weight:500;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.liyan-scicomp .scicomp-accel-list{display:grid;gap:8px;padding-top:8px;border-top:1px solid var(--border)}
.liyan-scicomp .scicomp-accel-item{display:grid;gap:4px}
.liyan-scicomp .scicomp-accel-top{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:baseline;justify-content:space-between;font-size:var(--ui-text-xs)}
.liyan-scicomp .scicomp-bar-track{height:6px;border-radius:999px;background:var(--border);overflow:hidden;display:flex}
.liyan-scicomp .scicomp-bar-fill{height:100%;background:#16a34a;border-radius:999px;transition:width 160ms ease}
.liyan-scicomp .scicomp-models-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.liyan-scicomp .scicomp-filter-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.liyan-scicomp .scicomp-filter-pill{appearance:none;border:1px solid var(--border);background:var(--card);color:var(--foreground);border-radius:999px;padding:4px 10px;font-size:var(--ui-text-xs);line-height:1.4;cursor:pointer;display:inline-flex;align-items:center;gap:5px;transition:background-color 120ms ease,border-color 120ms ease}
.liyan-scicomp .scicomp-filter-pill:hover{border-color:var(--ring)}
.liyan-scicomp .scicomp-filter-pill[aria-pressed="true"]{border-color:var(--ring);background:var(--accent);font-weight:600}
.liyan-scicomp .scicomp-filter-count{font-variant-numeric:tabular-nums;color:var(--muted-foreground)}
.liyan-scicomp .scicomp-jobs-list{display:grid;gap:10px}
.liyan-scicomp .scicomp-job-top{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;justify-content:space-between}
.liyan-scicomp .scicomp-job-badges{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.liyan-scicomp .scicomp-job-id{font-size:var(--ui-text-xs);color:var(--muted-foreground);overflow-wrap:anywhere}
.liyan-scicomp .scicomp-job-meta{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:var(--ui-text-xs);color:var(--muted-foreground)}
.liyan-scicomp .scicomp-job-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.liyan-scicomp .scicomp-confidence-box{border-top:1px solid var(--border);padding-top:10px;display:grid;gap:8px}
.liyan-scicomp .scicomp-confidence-stats{display:flex;flex-wrap:wrap;gap:8px 16px;font-size:var(--ui-text-xs)}
.liyan-scicomp .scicomp-band-bar{height:8px;border-radius:999px;overflow:hidden;display:flex;background:var(--border)}
.liyan-scicomp .scicomp-band-seg{height:100%}
.liyan-scicomp .scicomp-band-very-high{background:#0053d6}
.liyan-scicomp .scicomp-band-confident{background:#38bdf8}
.liyan-scicomp .scicomp-band-low{background:#eab308}
.liyan-scicomp .scicomp-band-very-low{background:#f97316}
.liyan-scicomp .scicomp-band-legend{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:var(--ui-text-2xs);color:var(--muted-foreground)}
.liyan-scicomp .scicomp-band-dot{display:inline-block;width:8px;height:8px;border-radius:999px;margin-right:4px;vertical-align:middle}
.liyan-scicomp .scicomp-error{color:var(--destructive);overflow-wrap:anywhere;font-size:var(--ui-text-xs)}
.liyan-scicomp .scicomp-empty{min-height:110px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:6px;border:1px dashed var(--border);border-radius:8px;padding:16px;background:var(--card)}
.liyan-scicomp .scicomp-note{font-size:var(--ui-text-xs);color:var(--muted-foreground)}
@container(min-width:540px){.liyan-scicomp .scicomp-kpi-grid{grid-template-columns:repeat(5,minmax(0,1fr))}}
@container(min-width:680px){.liyan-scicomp .scicomp-cluster-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(prefers-reduced-motion:reduce){.liyan-scicomp .scicomp-bar-fill,.liyan-scicomp .scicomp-filter-pill{transition:none}}
.dark .liyan-scicomp .scicomp-chip[data-tone="ok"]{background:#10251a;border-color:#1f5133;color:#8edcaa}
.dark .liyan-scicomp .scicomp-chip[data-tone="busy"]{background:#12213a;border-color:#1e40af;color:#93c5fd}
.dark .liyan-scicomp .scicomp-chip[data-tone="warn"]{background:#241f10;border-color:#4a3d1c;color:#e6c879}
.dark .liyan-scicomp .scicomp-chip[data-tone="fault"]{background:#2a1313;border-color:#5a2020;color:#fca5a5}
.dark .liyan-scicomp .scicomp-bar-fill{background:#22c55e}
.dark .liyan-scicomp .scicomp-band-very-high{background:#3b82f6}
`;
