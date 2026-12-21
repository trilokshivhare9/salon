import { ApiClient, formatTime12h } from '../../api.js';
import { Icons } from '../../icons.js';

const STYLE_ELEMENT_ID = 'sa-design-system-styles-v2';

/**
 * Injects elevated dark-mode design tokens & components for Super Admin.
 * Features layered depth, top-edge bevel highlights, semantic color accents,
 * and plain-English scannable cards/tables.
 */
export function ensureSuperAdminDesignStyles() {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ELEMENT_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = `
        :root {
            --sa-bg-canvas: #080b12;
            --sa-bg-surface: #101521;
            --sa-bg-card: #141a29;
            --sa-bg-raised: #192135;
            --sa-bg-hover: #1f2942;
            --sa-border: rgba(148, 163, 184, 0.14);
            --sa-border-strong: rgba(148, 163, 184, 0.26);
            --sa-bevel: inset 0 1px 0 rgba(255, 255, 255, 0.07);
            --sa-shadow-sm: 0 6px 20px -10px rgba(0, 0, 0, 0.65);
            --sa-shadow-md: 0 16px 36px -14px rgba(0, 0, 0, 0.78);
            --sa-text-primary: #f8fafc;
            --sa-text-secondary: #cbd5e1;
            --sa-text-muted: #94a3b8;
            --sa-accent: #8b5cf6;
            --sa-accent-hover: #7c3aed;
            --sa-accent-soft: rgba(139, 92, 246, 0.16);
            --sa-sky: #38bdf8;
            --sa-emerald: #10b981;
            --sa-amber: #f59e0b;
            --sa-rose: #f43f5e;
            --sa-radius: 12px;
            --sa-radius-sm: 8px;
        }

        .sa-root {
            color: var(--sa-text-primary);
            font-variant-numeric: tabular-nums;
            -webkit-font-smoothing: antialiased;
            min-height: 100vh;
            background:
                radial-gradient(ellipse 75% 320px at 18% -60px, rgba(139, 92, 246, 0.14), transparent 70%),
                radial-gradient(ellipse 65% 280px at 82% -40px, rgba(56, 189, 248, 0.10), transparent 70%),
                var(--sa-bg-canvas);
        }

        .sa-mono {
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        }

        /* Header & Shell */
        .sa-topbar {
            background: rgba(10, 14, 23, 0.86);
            backdrop-filter: blur(14px);
            border-bottom: 1px solid var(--sa-border);
            box-shadow: 0 4px 20px -8px rgba(0, 0, 0, 0.5);
            position: sticky;
            top: 0;
            z-index: 30;
        }

        .sa-topbar-inner {
            max-width: 1360px;
            margin: 0 auto;
            padding: 14px 24px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            flex-wrap: wrap;
        }

        .sa-brand {
            display: flex;
            align-items: center;
            gap: 12px;
        }

        .sa-brand-mark {
            width: 36px;
            height: 36px;
            border-radius: 10px;
            background: linear-gradient(135deg, rgba(139, 92, 246, 0.35), rgba(56, 189, 248, 0.25));
            border: 1px solid rgba(167, 139, 250, 0.45);
            box-shadow: 0 4px 14px rgba(139, 92, 246, 0.25), var(--sa-bevel);
            color: #e9d5ff;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }

        .sa-brand-title {
            font-size: 15.5px;
            font-weight: 600;
            letter-spacing: -0.015em;
            color: var(--sa-text-primary);
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .sa-brand-sub {
            font-size: 12px;
            color: var(--sa-text-muted);
            margin-top: 1px;
        }

        /* Color-coded Icon Wells */
        .sa-icon-well {
            width: 30px;
            height: 30px;
            border-radius: 8px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            box-shadow: var(--sa-bevel);
        }
        .sa-icon-well-violet { background: rgba(139, 92, 246, 0.18); border: 1px solid rgba(139, 92, 246, 0.35); color: #c4b5fd; }
        .sa-icon-well-sky { background: rgba(56, 189, 248, 0.16); border: 1px solid rgba(56, 189, 248, 0.34); color: #7dd3fc; }
        .sa-icon-well-emerald { background: rgba(16, 185, 129, 0.16); border: 1px solid rgba(16, 185, 129, 0.34); color: #6ee7b7; }
        .sa-icon-well-amber { background: rgba(245, 158, 11, 0.16); border: 1px solid rgba(245, 158, 11, 0.35); color: #fcd34d; }
        .sa-icon-well-rose { background: rgba(244, 63, 94, 0.16); border: 1px solid rgba(244, 63, 94, 0.36); color: #fda4af; }

        /* Badges */
        .sa-badge {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 3px 9px;
            border-radius: 9999px;
            font-size: 11px;
            font-weight: 500;
            line-height: 1.45;
            border: 1px solid var(--sa-border);
            background: var(--sa-bg-raised);
            color: var(--sa-text-secondary);
            white-space: nowrap;
        }

        .sa-badge-accent, .sa-badge-violet {
            background: rgba(139, 92, 246, 0.16);
            border-color: rgba(139, 92, 246, 0.36);
            color: #ddd6fe;
        }
        .sa-badge-emerald {
            background: rgba(16, 185, 129, 0.15);
            border-color: rgba(16, 185, 129, 0.36);
            color: #6ee7b7;
        }
        .sa-badge-amber {
            background: rgba(245, 158, 11, 0.15);
            border-color: rgba(245, 158, 11, 0.36);
            color: #fcd34d;
        }
        .sa-badge-rose {
            background: rgba(244, 63, 94, 0.16);
            border-color: rgba(244, 63, 94, 0.38);
            color: #fda4af;
        }
        .sa-badge-sky {
            background: rgba(56, 189, 248, 0.15);
            border-color: rgba(56, 189, 248, 0.34);
            color: #7dd3fc;
        }
        .sa-badge-slate {
            background: rgba(148, 163, 184, 0.12);
            border-color: rgba(148, 163, 184, 0.25);
            color: #cbd5e1;
        }

        .sa-dot {
            width: 6px;
            height: 6px;
            border-radius: 9999px;
            flex-shrink: 0;
        }

        .sa-dot-emerald { background: var(--sa-emerald); box-shadow: 0 0 8px rgba(16, 185, 129, 0.65); }
        .sa-dot-amber { background: var(--sa-amber); box-shadow: 0 0 8px rgba(245, 158, 11, 0.65); }
        .sa-dot-rose { background: var(--sa-rose); box-shadow: 0 0 8px rgba(244, 63, 94, 0.65); }
        .sa-dot-slate { background: #64748b; }

        .sa-container {
            max-width: 1360px;
            margin: 0 auto;
            padding: 20px 24px 64px;
        }

        /* Tabs */
        .sa-tabs-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            border-bottom: 1px solid var(--sa-border);
            margin-bottom: 22px;
            flex-wrap: wrap;
        }

        .sa-tabs-group {
            display: flex;
            align-items: center;
            gap: 6px;
        }

        .sa-tab {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 10px 14px;
            font-size: 13.5px;
            font-weight: 500;
            color: var(--sa-text-muted);
            background: transparent;
            border: none;
            border-bottom: 2px solid transparent;
            cursor: pointer;
            transition: color 0.15s ease, border-color 0.15s ease;
            margin-bottom: -1px;
        }

        .sa-tab:hover {
            color: var(--sa-text-primary);
        }

        .sa-tab.is-active {
            color: var(--sa-text-primary);
            border-bottom-color: var(--sa-accent);
        }

        .sa-tab-count {
            font-size: 11px;
            font-weight: 600;
            padding: 1px 7px;
            border-radius: 9999px;
            background: var(--sa-bg-raised);
            color: var(--sa-text-secondary);
            border: 1px solid var(--sa-border);
        }

        .sa-tab-count.is-danger {
            background: rgba(244, 63, 94, 0.2);
            border-color: rgba(244, 63, 94, 0.45);
            color: #fda4af;
        }

        /* Buttons */
        .sa-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            height: 33px;
            padding: 0 13px;
            border-radius: var(--sa-radius-sm);
            font-size: 12.5px;
            font-weight: 500;
            border: 1px solid var(--sa-border);
            background: var(--sa-bg-raised);
            box-shadow: var(--sa-bevel);
            color: var(--sa-text-primary);
            cursor: pointer;
            transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
            white-space: nowrap;
        }

        .sa-btn:hover {
            background: var(--sa-bg-hover);
            border-color: var(--sa-border-strong);
        }

        .sa-btn-primary {
            background: linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%);
            border-color: rgba(167, 139, 250, 0.5);
            box-shadow: 0 6px 18px -6px rgba(139, 92, 246, 0.65), var(--sa-bevel);
            color: #ffffff;
        }

        .sa-btn-primary:hover {
            background: linear-gradient(135deg, #9333ea 0%, #7c3aed 100%);
            border-color: rgba(196, 181, 253, 0.65);
        }

        .sa-btn-soft-violet {
            background: rgba(139, 92, 246, 0.16);
            border-color: rgba(139, 92, 246, 0.38);
            color: #ddd6fe;
        }
        .sa-btn-soft-violet:hover {
            background: rgba(139, 92, 246, 0.25);
            border-color: rgba(139, 92, 246, 0.55);
        }

        .sa-btn-ghost {
            background: transparent;
            border-color: transparent;
            box-shadow: none;
            color: var(--sa-text-muted);
        }

        .sa-btn-ghost:hover {
            background: var(--sa-bg-raised);
            color: var(--sa-text-primary);
        }

        .sa-btn-danger-ghost {
            background: rgba(244, 63, 94, 0.08);
            border-color: rgba(244, 63, 94, 0.26);
            color: #fda4af;
        }

        .sa-btn-danger-ghost:hover {
            background: rgba(244, 63, 94, 0.18);
            border-color: rgba(244, 63, 94, 0.48);
        }

        /* Segmented Control */
        .sa-segmented {
            display: inline-flex;
            align-items: center;
            padding: 3px;
            background: var(--sa-bg-canvas);
            border: 1px solid var(--sa-border);
            border-radius: var(--sa-radius-sm);
        }

        .sa-seg-btn {
            height: 26px;
            padding: 0 11px;
            border: none;
            border-radius: 5px;
            background: transparent;
            color: var(--sa-text-muted);
            font-size: 12px;
            font-weight: 500;
            cursor: pointer;
            transition: background 0.15s ease, color 0.15s ease;
            white-space: nowrap;
        }

        .sa-seg-btn:hover {
            color: var(--sa-text-primary);
        }

        .sa-seg-btn.is-active {
            background: var(--sa-bg-raised);
            color: var(--sa-text-primary);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4), inset 0 0 0 1px var(--sa-border-strong);
        }

        /* Elevated KPI Grid with Subtle Color Depth */
        .sa-kpi-strip {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 14px;
            margin-bottom: 20px;
        }

        .sa-kpi-cell {
            background: linear-gradient(180deg, rgba(255, 255, 255, 0.035) 0%, rgba(255, 255, 255, 0.008) 100%), var(--sa-bg-surface);
            border: 1px solid var(--sa-border);
            border-top-width: 2px;
            border-radius: var(--sa-radius);
            padding: 16px 18px;
            box-shadow: var(--sa-bevel), var(--sa-shadow-sm);
            display: flex;
            flex-direction: column;
            gap: 8px;
            transition: border-color 0.15s ease, transform 0.15s ease;
        }

        .sa-kpi-cell:hover {
            transform: translateY(-1px);
            border-color: var(--sa-border-strong);
        }

        .sa-kpi-cell.is-tone-violet { border-top-color: rgba(139, 92, 246, 0.75); }
        .sa-kpi-cell.is-tone-sky { border-top-color: rgba(56, 189, 248, 0.75); }
        .sa-kpi-cell.is-tone-emerald { border-top-color: rgba(16, 185, 129, 0.75); }
        .sa-kpi-cell.is-tone-amber { border-top-color: rgba(245, 158, 11, 0.8); }
        .sa-kpi-cell.is-tone-rose { border-top-color: rgba(244, 63, 94, 0.8); }

        .sa-kpi-label {
            font-size: 12.5px;
            font-weight: 500;
            color: var(--sa-text-secondary);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }

        .sa-kpi-value {
            font-size: 27px;
            font-weight: 700;
            letter-spacing: -0.025em;
            line-height: 1.15;
            color: var(--sa-text-primary);
            display: flex;
            align-items: baseline;
            gap: 7px;
        }

        .sa-kpi-unit {
            font-size: 13px;
            font-weight: 500;
            color: var(--sa-text-muted);
        }

        .sa-kpi-meta {
            font-size: 12px;
            color: var(--sa-text-muted);
            line-height: 1.45;
        }

        /* Elevated Panels */
        .sa-panel {
            background: linear-gradient(180deg, rgba(255, 255, 255, 0.03) 0%, rgba(255, 255, 255, 0.006) 100%), var(--sa-bg-surface);
            border: 1px solid var(--sa-border);
            border-radius: var(--sa-radius);
            padding: 20px 22px;
            box-shadow: var(--sa-bevel), var(--sa-shadow-sm);
        }

        .sa-panel-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin-bottom: 16px;
            flex-wrap: wrap;
        }

        .sa-panel-title {
            font-size: 14.5px;
            font-weight: 600;
            letter-spacing: -0.01em;
            color: var(--sa-text-primary);
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .sa-panel-sub {
            font-size: 12.5px;
            color: var(--sa-text-muted);
            margin-top: 2px;
        }

        /* Tenant Overview Grid */
        .sa-tenant-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
            gap: 16px;
        }

        .sa-tenant-card {
            background: linear-gradient(180deg, rgba(255, 255, 255, 0.035) 0%, rgba(255, 255, 255, 0.005) 100%), var(--sa-bg-card);
            border: 1px solid var(--sa-border);
            border-top-width: 2px;
            border-top-color: rgba(148, 163, 184, 0.25);
            border-radius: var(--sa-radius);
            padding: 18px;
            box-shadow: var(--sa-bevel), var(--sa-shadow-sm);
            display: flex;
            flex-direction: column;
            gap: 14px;
            cursor: pointer;
            transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
        }

        .sa-tenant-card:hover {
            transform: translateY(-2px);
            border-color: rgba(139, 92, 246, 0.42);
            box-shadow: var(--sa-bevel), var(--sa-shadow-md);
            background: linear-gradient(180deg, rgba(139, 92, 246, 0.06) 0%, rgba(255, 255, 255, 0.01) 100%), #171e30;
        }

        .sa-tenant-card.is-live { border-top-color: rgba(16, 185, 129, 0.65); }
        .sa-tenant-card.is-setup { border-top-color: rgba(245, 158, 11, 0.7); }
        .sa-tenant-card.has-attention { border-top-color: rgba(244, 63, 94, 0.75); }

        .sa-tenant-metrics {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            border: 1px solid var(--sa-border);
            border-radius: 9px;
            background: rgba(8, 11, 18, 0.72);
            overflow: hidden;
        }

        .sa-tenant-metric {
            padding: 10px 10px;
            border-right: 1px solid var(--sa-border);
        }

        .sa-tenant-metric:last-child {
            border-right: none;
        }

        .sa-tenant-metric-lbl {
            font-size: 10.5px;
            font-weight: 500;
            color: var(--sa-text-muted);
            letter-spacing: 0.01em;
        }

        .sa-tenant-metric-val {
            font-size: 16px;
            font-weight: 600;
            color: var(--sa-text-primary);
            margin-top: 3px;
        }

        .sa-tenant-metric-sub {
            font-size: 10.5px;
            color: var(--sa-text-muted);
            margin-top: 1px;
        }

        /* Detail Grids */
        .sa-charts-grid {
            display: grid;
            grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr);
            gap: 16px;
            margin-bottom: 16px;
        }

        .sa-two-col {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 16px;
            margin-bottom: 16px;
        }

        /* Diagnostics Banner */
        .sa-diagnostics-list {
            display: flex;
            flex-direction: column;
            gap: 10px;
            margin-bottom: 20px;
        }

        .sa-diagnostic-item {
            background: var(--sa-bg-surface);
            border: 1px solid var(--sa-border);
            border-left-width: 3px;
            border-radius: 10px;
            padding: 14px 18px;
            box-shadow: var(--sa-bevel), var(--sa-shadow-sm);
            display: flex;
            align-items: flex-start;
            gap: 12px;
        }

        .sa-diagnostic-item.is-critical {
            border-left-color: var(--sa-rose);
            background: linear-gradient(90deg, rgba(244, 63, 94, 0.09) 0%, rgba(16, 21, 33, 0.96) 45%);
        }
        .sa-diagnostic-item.is-warning {
            border-left-color: var(--sa-amber);
            background: linear-gradient(90deg, rgba(245, 158, 11, 0.08) 0%, rgba(16, 21, 33, 0.96) 45%);
        }
        .sa-diagnostic-item.is-healthy {
            border-left-color: var(--sa-emerald);
            background: linear-gradient(90deg, rgba(16, 185, 129, 0.08) 0%, rgba(16, 21, 33, 0.96) 45%);
        }

        /* Compact Data Tables */
        .sa-table-wrap {
            overflow-x: auto;
        }

        .sa-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 12.5px;
        }

        .sa-table th {
            text-align: left;
            padding: 10px 12px;
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            color: var(--sa-text-muted);
            background: rgba(8, 11, 18, 0.45);
            border-bottom: 1px solid var(--sa-border);
            white-space: nowrap;
        }

        .sa-table td {
            padding: 11px 12px;
            border-bottom: 1px solid rgba(148, 163, 184, 0.07);
            color: var(--sa-text-secondary);
            vertical-align: middle;
        }

        .sa-table tr:last-child td {
            border-bottom: none;
        }

        .sa-table tbody tr:hover td {
            background: rgba(139, 92, 246, 0.05);
        }

        /* Inputs & Selects */
        .sa-input-wrap {
            position: relative;
            display: inline-flex;
            align-items: center;
        }

        .sa-input-icon {
            position: absolute;
            left: 10px;
            color: var(--sa-text-muted);
            pointer-events: none;
            display: flex;
        }

        .sa-input, .sa-select {
            height: 33px;
            padding: 0 12px;
            background: var(--sa-bg-canvas);
            border: 1px solid var(--sa-border);
            border-radius: var(--sa-radius-sm);
            color: var(--sa-text-primary);
            font-size: 12.5px;
            outline: none;
            transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }

        .sa-input-with-icon {
            padding-left: 32px;
        }

        .sa-input:focus, .sa-select:focus {
            border-color: var(--sa-accent);
            box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.15);
        }

        .sa-input::placeholder {
            color: #64748b;
        }

        /* Progress Track */
        .sa-progress-track {
            height: 6px;
            background: rgba(148, 163, 184, 0.12);
            border-radius: 9999px;
            overflow: hidden;
        }

        .sa-progress-fill {
            height: 100%;
            border-radius: 9999px;
        }

        @media (max-width: 1024px) {
            .sa-kpi-strip {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }
            .sa-charts-grid,
            .sa-two-col {
                grid-template-columns: 1fr;
            }
        }

        @media (max-width: 640px) {
            .sa-container {
                padding: 16px 14px 48px;
            }
            .sa-topbar-inner {
                padding: 12px 14px;
            }
            .sa-kpi-strip {
                grid-template-columns: 1fr;
            }
            .sa-tenant-grid {
                grid-template-columns: 1fr;
            }
            .sa-tenant-metrics {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }
            .sa-tenant-metric:nth-child(2) {
                border-right: none;
            }
            .sa-tenant-metric:nth-child(1),
            .sa-tenant-metric:nth-child(2) {
                border-bottom: 1px solid var(--sa-border);
            }
        }
    `;
    document.head.appendChild(style);
}

/**
 * Escapes HTML special characters for safe template rendering.
 */
function esc(val) {
    if (val === null || val === undefined) return '';
    return String(val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatDateShort(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTimeShort(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
}

function getStatusBadgeClass(status) {
    switch (status) {
        case 'COMPLETED':
        case 'ACTIVE':
        case 'HEALTHY':
        case 'RESOLVED':
            return 'sa-badge-emerald';
        case 'BOOKED':
        case 'CONFIRMED':
        case 'IN_PROGRESS':
        case 'ONBOARDING':
            return 'sa-badge-sky';
        case 'INACTIVE':
        case 'SUSPENDED':
            return 'sa-badge-amber';
        case 'CANCELLED':
        case 'NO_SHOW':
        case 'DELETED':
        case 'UNRESOLVED':
            return 'sa-badge-rose';
        default:
            return 'sa-badge-slate';
    }
}

function getStatusDotClass(status) {
    switch (status) {
        case 'COMPLETED':
        case 'ACTIVE':
        case 'HEALTHY':
        case 'RESOLVED':
            return 'sa-dot-emerald';
        case 'BOOKED':
        case 'CONFIRMED':
        case 'IN_PROGRESS':
        case 'ONBOARDING':
        case 'INACTIVE':
            return 'sa-dot-amber';
        case 'CANCELLED':
        case 'NO_SHOW':
        case 'SUSPENDED':
        case 'DELETED':
        case 'UNRESOLVED':
            return 'sa-dot-rose';
        default:
            return 'sa-dot-slate';
    }
}

function getSourceLabel(source) {
    switch (source) {
        case 'WHATSAPP':
            return 'WhatsApp Bot';
        case 'WEB':
            return 'Web Booking';
        case 'QUICK_BOOK':
            return 'Quick Book';
        case 'WALK_IN':
            return 'Walk-in Desk';
        default:
            return source || 'Other';
    }
}

export class SuperAdminSalonDetailView {
    constructor({ container, salonId, onBack, onOpenLinkWhatsApp }) {
        this.container = container;
        this.salonId = salonId;
        this.onBack = onBack;
        this.onOpenLinkWhatsApp = onOpenLinkWhatsApp;
        this.days = 14;
        this.activeLogTab = 'appointments';
        this.customerSearch = '';
        this.analytics = null;
        ensureSuperAdminDesignStyles();
    }

    async loadAndRender() {
        this.renderLoading();
        try {
            const response = await ApiClient.getSalonAnalyticsPlatform(this.salonId, this.days);
            this.analytics = response.data || response;
            this.render();
        } catch (error) {
            this.container.innerHTML = `
                <div class="sa-panel" style="padding:40px 24px;text-align:center;">
                    <div class="sa-icon-well sa-icon-well-rose" style="width:44px;height:44px;margin:0 auto 12px;">
                        ${Icons.alertTriangle({ size: 22 })}
                    </div>
                    <h3 style="margin:0 0 6px;font-size:16px;font-weight:600;color:var(--sa-text-primary);">Unable to load salon analytics</h3>
                    <p style="margin:0 0 18px;font-size:13px;color:var(--sa-text-secondary);">${esc(error.message || 'Unknown error occurred')}</p>
                    <div style="display:inline-flex;gap:8px;">
                        <button type="button" id="btn-detail-back-err" class="sa-btn">${Icons.chevronLeft({ size: 14 })} Back to Salons</button>
                        <button type="button" id="btn-detail-retry" class="sa-btn sa-btn-primary">${Icons.refreshCw({ size: 14 })} Retry</button>
                    </div>
                </div>
            `;
            document.getElementById('btn-detail-back-err')?.addEventListener('click', () => this.onBack());
            document.getElementById('btn-detail-retry')?.addEventListener('click', () => this.loadAndRender());
        }
    }

    renderLoading() {
        this.container.innerHTML = `
            <div class="sa-panel" style="padding:48px 24px;text-align:center;">
                <div style="font-size:13.5px;font-weight:500;color:var(--sa-text-secondary);">Loading salon operational report...</div>
            </div>
        `;
    }

    render() {
        const data = this.analytics;
        if (!data) return;

        const {
            salon,
            kpis,
            charts,
            insights = [],
            topServices = [],
            stylistPerformance = [],
            customers = [],
            recentAppointments = [],
            recentWhatsappFailures = [],
            recentErrorLogs = [],
            periodDays,
        } = data;

        const ownerLabel = salon.owner
            ? `${esc(salon.owner.name)} (${esc(salon.owner.email)})`
            : 'No owner assigned';
        const locationLabel = [salon.city, salon.address].filter(Boolean).join(' · ') || 'No address set';
        const publicUrl = `${window.location.origin}/#book/${salon.slug}`;
        const statusDot = getStatusDotClass(salon.status);
        const statusBadgeClass = getStatusBadgeClass(salon.status);
        const statusText = salon.status === 'ACTIVE' ? 'Live' : salon.status === 'INACTIVE' ? 'Paused' : salon.status;
        const waConnected = salon.whatsappMode === 'DEDICATED';

        this.container.innerHTML = `
            <!-- Salon Header Card -->
            <div class="sa-panel" style="margin-bottom:20px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--sa-text-muted);">
                        <button type="button" id="btn-detail-back" class="sa-btn" style="height:29px;padding:0 11px;">
                            ${Icons.chevronLeft({ size: 14 })} All Salons
                        </button>
                        <span>/</span>
                        <span style="color:var(--sa-text-primary);font-weight:500;">${esc(salon.name)}</span>
                    </div>

                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <div class="sa-segmented" role="group" aria-label="Timeframe">
                            ${[7, 14, 30].map((d) => `
                                <button type="button" class="sa-seg-btn btn-detail-days ${Number(periodDays) === d ? 'is-active' : ''}" data-days="${d}">Last ${d}d</button>
                            `).join('')}
                        </div>
                        <button type="button" id="btn-detail-refresh" class="sa-btn" title="Refresh analytics">
                            ${Icons.refreshCw({ size: 13 })} Refresh
                        </button>
                        <a href="${publicUrl}" target="_blank" rel="noopener" class="sa-btn sa-btn-soft-violet" style="text-decoration:none;">
                            ${Icons.externalLink({ size: 13 })} Booking Page
                        </a>
                    </div>
                </div>

                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;">
                    <div>
                        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                            <h1 style="margin:0;font-size:23px;font-weight:700;letter-spacing:-0.025em;color:var(--sa-text-primary);">${esc(salon.name)}</h1>
                            <span class="sa-badge ${statusBadgeClass}">
                                <span class="sa-dot ${statusDot}"></span>
                                ${esc(statusText)}
                            </span>
                            <span class="sa-badge sa-badge-violet sa-mono">${esc(salon.salonCode)}</span>
                            <span class="sa-badge ${waConnected ? 'sa-badge-emerald' : 'sa-badge-sky'}">
                                ${Icons.whatsapp({ size: 12 })}
                                ${waConnected ? `Dedicated Bot · ${esc(salon.whatsappDisplayPhoneNumber || 'Connected')}` : 'Shared WhatsApp Line'}
                            </span>
                        </div>

                        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-top:11px;font-size:12.5px;color:var(--sa-text-secondary);">
                            <span style="display:inline-flex;align-items:center;gap:6px;">
                                <span style="color:var(--sa-sky);display:inline-flex;">${Icons.user({ size: 13 })}</span> ${ownerLabel}
                            </span>
                            <span style="display:inline-flex;align-items:center;gap:6px;">
                                <span style="color:var(--sa-emerald);display:inline-flex;">${Icons.phone({ size: 13 })}</span> ${esc(salon.phone || '—')}
                            </span>
                            <span style="display:inline-flex;align-items:center;gap:6px;">
                                <span style="color:var(--sa-amber);display:inline-flex;">${Icons.mapPin({ size: 13 })}</span> ${esc(locationLabel)}
                            </span>
                            <span style="display:inline-flex;align-items:center;gap:6px;">
                                <span style="color:var(--sa-accent);display:inline-flex;">${Icons.calendar({ size: 13 })}</span> Joined ${formatDateShort(salon.createdAt)}
                            </span>
                        </div>
                    </div>

                    <div style="padding:9px 14px;background:rgba(8,11,18,0.65);border:1px solid var(--sa-border);border-radius:10px;display:flex;align-items:center;gap:16px;font-size:12.5px;color:var(--sa-text-secondary);">
                        <span><strong style="color:#c4b5fd;font-size:14px;">${salon.activeServicesCount}</strong> Services</span>
                        <span style="color:var(--sa-border-strong);">|</span>
                        <span><strong style="color:#7dd3fc;font-size:14px;">${salon.activeStylistsCount}</strong> Stylists</span>
                        <span style="color:var(--sa-border-strong);">|</span>
                        <span><strong style="color:#6ee7b7;font-size:14px;">${salon.openWorkingDays}/7</strong> Open Days</span>
                    </div>
                </div>
            </div>

            <!-- Actionable System Diagnostics -->
            ${insights.length > 0 ? `
                <div class="sa-diagnostics-list">
                    ${insights.map((ins) => {
                        const sev = ins.severity === 'critical' ? 'is-critical' : ins.severity === 'warning' ? 'is-warning' : 'is-healthy';
                        const wellClass = ins.severity === 'critical' ? 'sa-icon-well-rose' : ins.severity === 'warning' ? 'sa-icon-well-amber' : 'sa-icon-well-emerald';
                        const iconSvg = ins.severity === 'healthy' ? Icons.checkCircle2({ size: 16 }) : Icons.alertTriangle({ size: 16 });
                        return `
                            <div class="sa-diagnostic-item ${sev}">
                                <div class="sa-icon-well ${wellClass}">${iconSvg}</div>
                                <div style="flex:1;min-width:0;">
                                    <div style="font-size:13.5px;font-weight:600;color:var(--sa-text-primary);">${esc(ins.title)}</div>
                                    <p style="margin:3px 0 0;font-size:12.5px;color:var(--sa-text-secondary);line-height:1.45;">${esc(ins.detail)}</p>
                                    <p style="margin:5px 0 0;font-size:12px;color:var(--sa-text-muted);line-height:1.45;">
                                        <span style="color:var(--sa-text-primary);font-weight:500;">Recommended next step:</span> ${esc(ins.recommendation)}
                                    </p>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            ` : ''}

            <!-- 4-Column Color-Coded Operational KPI Strip -->
            <div class="sa-kpi-strip">
                <div class="sa-kpi-cell is-tone-sky">
                    <div class="sa-kpi-label">
                        <span>Total Customers</span>
                        <span class="sa-icon-well sa-icon-well-sky">${Icons.users({ size: 15 })}</span>
                    </div>
                    <div class="sa-kpi-value" style="color:#7dd3fc;">${kpis.totalCustomers}</div>
                    <div class="sa-kpi-meta">
                        +${kpis.newCustomersInPeriod} joined (${periodDays}d) · ${kpis.repeatRatePct}% repeat · ${kpis.blockedCustomersCount} blocked
                    </div>
                </div>

                <div class="sa-kpi-cell is-tone-violet">
                    <div class="sa-kpi-label">
                        <span>Bookings (${periodDays}d)</span>
                        <span class="sa-icon-well sa-icon-well-violet">${Icons.calendar({ size: 15 })}</span>
                    </div>
                    <div class="sa-kpi-value" style="color:#ddd6fe;">
                        ${kpis.periodBookings}
                        <span class="sa-kpi-unit">of ${kpis.totalBookingsAllTime} total</span>
                    </div>
                    <div class="sa-kpi-meta">
                        ${kpis.periodCompleted} completed (${kpis.completionRatePct}% rate) · ${kpis.allTimeCompleted} lifetime done
                    </div>
                </div>

                <div class="sa-kpi-cell ${kpis.cancelRatePct >= 20 ? 'is-tone-rose' : 'is-tone-amber'}">
                    <div class="sa-kpi-label">
                        <span>Cancellations &amp; No-Shows</span>
                        <span class="sa-icon-well ${kpis.cancelRatePct >= 20 ? 'sa-icon-well-rose' : 'sa-icon-well-amber'}">${Icons.alertCircle({ size: 15 })}</span>
                    </div>
                    <div class="sa-kpi-value" style="color:${kpis.cancelRatePct >= 20 ? '#fda4af' : '#fcd34d'};">${kpis.cancelRatePct}%</div>
                    <div class="sa-kpi-meta">
                        Customer: ${kpis.periodCancelledByCustomer} · Salon: ${kpis.periodCancelledBySalon} · Auto-expired: ${kpis.periodCancelledBySystem}
                    </div>
                </div>

                <div class="sa-kpi-cell ${kpis.whatsappFailed > 0 ? 'is-tone-amber' : 'is-tone-emerald'}">
                    <div class="sa-kpi-label">
                        <span>WhatsApp Message Delivery</span>
                        <span class="sa-icon-well ${kpis.whatsappFailed > 0 ? 'sa-icon-well-amber' : 'sa-icon-well-emerald'}">${Icons.whatsapp({ size: 15 })}</span>
                    </div>
                    <div class="sa-kpi-value" style="color:${kpis.whatsappFailed > 0 ? '#fcd34d' : '#6ee7b7'};">${kpis.whatsappDeliveryRatePct}%</div>
                    <div class="sa-kpi-meta">
                        ${kpis.whatsappOutbound} sent · ${kpis.whatsappInbound} received · ${kpis.whatsappFailed} failed · ${kpis.notificationSuccessRate}% alerts OK
                    </div>
                </div>
            </div>

            <!-- Charts Grid -->
            <div class="sa-charts-grid">
                <div class="sa-panel">
                    <div class="sa-panel-header">
                        <div>
                            <div class="sa-panel-title">Daily Booking Activity</div>
                            <div class="sa-panel-sub">Shows completed visits vs active bookings vs cancellations over the last ${periodDays} days</div>
                        </div>
                        <div style="display:flex;align-items:center;gap:14px;font-size:12px;color:var(--sa-text-secondary);">
                            <span style="display:inline-flex;align-items:center;gap:6px;">
                                <span class="sa-dot" style="background:var(--sa-emerald);"></span> Completed
                            </span>
                            <span style="display:inline-flex;align-items:center;gap:6px;">
                                <span class="sa-dot" style="background:var(--sa-accent);"></span> Booked
                            </span>
                            <span style="display:inline-flex;align-items:center;gap:6px;">
                                <span class="sa-dot" style="background:var(--sa-rose);"></span> Cancelled
                            </span>
                        </div>
                    </div>
                    ${this.renderDailyTrendChart(charts.dailyTrend, kpis.periodBookings)}
                </div>

                <div class="sa-panel" style="display:flex;flex-direction:column;gap:20px;">
                    <div>
                        <div class="sa-panel-header" style="margin-bottom:10px;">
                            <div>
                                <div class="sa-panel-title">Where Bookings Come From</div>
                                <div class="sa-panel-sub">Channel mix for the last ${periodDays} days</div>
                            </div>
                        </div>
                        ${this.renderSourceBreakdown(charts.sourceBreakdown)}
                    </div>
                    <div style="border-top:1px solid var(--sa-border);padding-top:16px;">
                        <div class="sa-panel-header" style="margin-bottom:10px;">
                            <div>
                                <div class="sa-panel-title">Busiest Hours of Day</div>
                                <div class="sa-panel-sub">Highlighted purple bar marks peak booking hour</div>
                            </div>
                        </div>
                        ${this.renderHourlyHeatmap(charts.hourlyDistribution)}
                    </div>
                </div>
            </div>

            <!-- Top Services & Stylist Utilization -->
            <div class="sa-two-col">
                <div class="sa-panel">
                    <div class="sa-panel-header">
                        <div>
                            <div class="sa-panel-title">Most Requested Services (${periodDays}d)</div>
                            <div class="sa-panel-sub">Popularity share across active &amp; completed appointments</div>
                        </div>
                    </div>
                    ${topServices.length === 0 ? `
                        <div style="padding:28px 12px;text-align:center;font-size:12.5px;color:var(--sa-text-muted);background:rgba(8,11,18,0.45);border-radius:8px;">
                            No service bookings recorded during this period yet.
                        </div>
                    ` : `
                        <div style="display:flex;flex-direction:column;gap:12px;">
                            ${topServices.map((svc, idx) => {
                                const barColors = ['#8b5cf6', '#38bdf8', '#10b981', '#f59e0b', '#ec4899'];
                                const barColor = barColors[idx % barColors.length];
                                return `
                                    <div>
                                        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;margin-bottom:5px;">
                                            <span style="color:var(--sa-text-primary);font-weight:500;">${esc(svc.name)}</span>
                                            <span style="color:var(--sa-text-secondary);">
                                                <strong style="color:var(--sa-text-primary);">${svc.count}</strong> bookings · ${svc.sharePct}%
                                            </span>
                                        </div>
                                        <div class="sa-progress-track">
                                            <div class="sa-progress-fill" style="width:${Math.min(100, Math.max(5, svc.sharePct))}%;background:${barColor};"></div>
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    `}
                </div>

                <div class="sa-panel">
                    <div class="sa-panel-header">
                        <div>
                            <div class="sa-panel-title">Stylist Workload &amp; Completion (${periodDays}d)</div>
                            <div class="sa-panel-sub">How many services each stylist handles and their completion rate</div>
                        </div>
                    </div>
                    ${stylistPerformance.length === 0 ? `
                        <div style="padding:28px 12px;text-align:center;font-size:12.5px;color:var(--sa-text-muted);background:rgba(8,11,18,0.45);border-radius:8px;">
                            No stylists added yet for this salon.
                        </div>
                    ` : `
                        <div class="sa-table-wrap">
                            <table class="sa-table">
                                <thead>
                                    <tr>
                                        <th>Stylist Name</th>
                                        <th style="text-align:right;">Assigned Services</th>
                                        <th style="text-align:right;">Bookings</th>
                                        <th style="text-align:right;">Completed</th>
                                        <th style="text-align:right;">Done Rate</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${stylistPerformance.map((st) => `
                                        <tr>
                                            <td style="color:var(--sa-text-primary);font-weight:500;">${esc(st.name)}</td>
                                            <td style="text-align:right;">${st.assignedServicesCount}</td>
                                            <td style="text-align:right;color:var(--sa-text-primary);font-weight:600;">${st.bookings}</td>
                                            <td style="text-align:right;">${st.completed}</td>
                                            <td style="text-align:right;">
                                                <span class="sa-badge ${st.completionRatePct >= 80 ? 'sa-badge-emerald' : st.completionRatePct >= 50 ? 'sa-badge-amber' : 'sa-badge-slate'}">
                                                    <span class="sa-dot ${st.completionRatePct >= 80 ? 'sa-dot-emerald' : st.completionRatePct >= 50 ? 'sa-dot-amber' : 'sa-dot-slate'}"></span>
                                                    ${st.completionRatePct}%
                                                </span>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>
            </div>

            <!-- Customer Directory -->
            <div class="sa-panel" style="margin-bottom:16px;">
                <div class="sa-panel-header">
                    <div>
                        <div class="sa-panel-title">Salon Customers (${customers.length})</div>
                        <div class="sa-panel-sub">Visit count, repeat loyalty, and no-show strike standing</div>
                    </div>
                    <div class="sa-input-wrap">
                        <span class="sa-input-icon">${Icons.search({ size: 13 })}</span>
                        <input type="text" id="detail-customer-search" class="sa-input sa-input-with-icon" value="${esc(this.customerSearch)}" placeholder="Search customer name or phone..." style="width:240px;">
                    </div>
                </div>
                <div id="detail-customer-table-wrap" class="sa-table-wrap">
                    ${this.renderCustomersTable(customers)}
                </div>
            </div>

            <!-- Logs Drill-Down -->
            <div class="sa-panel">
                <div class="sa-panel-header">
                    <div>
                        <div class="sa-panel-title">Activity &amp; Diagnostics Feed</div>
                        <div class="sa-panel-sub">Inspect recent bookings, failed WhatsApp messages, or salon-specific API errors</div>
                    </div>
                    <div class="sa-segmented">
                        <button type="button" class="sa-seg-btn btn-detail-log-tab ${this.activeLogTab === 'appointments' ? 'is-active' : ''}" data-log-tab="appointments">
                            Recent Bookings (${recentAppointments.length})
                        </button>
                        <button type="button" class="sa-seg-btn btn-detail-log-tab ${this.activeLogTab === 'wa_failures' ? 'is-active' : ''}" data-log-tab="wa_failures">
                            WhatsApp Failures (${recentWhatsappFailures.length})
                        </button>
                        <button type="button" class="sa-seg-btn btn-detail-log-tab ${this.activeLogTab === 'errors' ? 'is-active' : ''}" data-log-tab="errors">
                            API Errors (${recentErrorLogs.length})
                        </button>
                    </div>
                </div>
                <div id="detail-log-tab-body" class="sa-table-wrap">
                    ${this.renderLogTabBody(recentAppointments, recentWhatsappFailures, recentErrorLogs)}
                </div>
            </div>
        `;

        this.attachEvents();
    }

    renderDailyTrendChart(dailyTrend, periodBookings = 0) {
        if (!dailyTrend || dailyTrend.length === 0) {
            return '<div style="padding:44px 12px;text-align:center;font-size:12.5px;color:var(--sa-text-muted);background:rgba(8,11,18,0.45);border-radius:8px;">No booking activity recorded for this range.</div>';
        }

        if (periodBookings === 0) {
            return '<div style="padding:52px 16px;text-align:center;font-size:13px;color:var(--sa-text-muted);background:rgba(8,11,18,0.45);border:1px dashed var(--sa-border);border-radius:8px;">No bookings recorded in the selected timeframe yet. Activity bars will appear here as soon as customers book slots.</div>';
        }

        const width = 660;
        const height = 195;
        const padLeft = 30;
        const padRight = 10;
        const padTop = 12;
        const padBottom = 26;
        const chartW = width - padLeft - padRight;
        const chartH = height - padTop - padBottom;

        const maxVal = Math.max(4, ...dailyTrend.map((d) => d.total));
        const slotW = chartW / dailyTrend.length;
        const barW = Math.max(6, Math.min(22, slotW * 0.56));
        const labelStep = dailyTrend.length > 16 ? 4 : dailyTrend.length > 10 ? 2 : 1;

        const gridLines = [0, 0.5, 1].map((frac) => {
            const y = padTop + chartH - frac * chartH;
            const val = Math.round(frac * maxVal);
            return `
                <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="rgba(148,163,184,0.12)" stroke-width="1" />
                <text x="${padLeft - 6}" y="${y + 3}" fill="#94a3b8" font-size="10" text-anchor="end">${val}</text>
            `;
        }).join('');

        const bars = dailyTrend.map((d, idx) => {
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const activeOther = Math.max(0, d.total - d.completed - d.cancelled);

            const completedH = (d.completed / maxVal) * chartH;
            const activeH = (activeOther / maxVal) * chartH;
            const cancelledH = (d.cancelled / maxVal) * chartH;

            let yCursor = padTop + chartH;
            const rects = [];

            if (d.completed > 0) {
                yCursor -= completedH;
                rects.push(`<rect x="${x}" y="${yCursor}" width="${barW}" height="${completedH}" rx="2.5" fill="#10b981" />`);
            }
            if (activeOther > 0) {
                yCursor -= activeH;
                rects.push(`<rect x="${x}" y="${yCursor}" width="${barW}" height="${activeH}" rx="2.5" fill="#8b5cf6" />`);
            }
            if (d.cancelled > 0) {
                yCursor -= cancelledH;
                rects.push(`<rect x="${x}" y="${yCursor}" width="${barW}" height="${cancelledH}" rx="2.5" fill="#f43f5e" />`);
            }
            if (d.total === 0) {
                rects.push(`<rect x="${x}" y="${padTop + chartH - 2}" width="${barW}" height="2" rx="1" fill="rgba(148,163,184,0.16)" />`);
            }

            const showLabel = idx % labelStep === 0 || idx === dailyTrend.length - 1;
            const textEl = showLabel
                ? `<text x="${x + barW / 2}" y="${height - 6}" fill="#94a3b8" font-size="10" text-anchor="middle">${esc(d.label)}</text>`
                : '';

            const tooltip = `${d.label}: ${d.total} total (${d.completed} completed, ${activeOther} booked, ${d.cancelled} cancelled)`;
            return `<g><title>${esc(tooltip)}</title>${rects.join('')}${textEl}</g>`;
        }).join('');

        return `
            <div style="width:100%;overflow-x:auto;">
                <svg viewBox="0 0 ${width} ${height}" style="width:100%;min-width:440px;height:195px;display:block;">
                    ${gridLines}
                    ${bars}
                </svg>
            </div>
        `;
    }

    renderSourceBreakdown(sources) {
        if (!sources || sources.length === 0) {
            return '<div style="font-size:12.5px;color:var(--sa-text-muted);padding:12px;background:rgba(8,11,18,0.45);border-radius:8px;">No bookings recorded in this period.</div>';
        }
        const colors = {
            WHATSAPP: '#10b981',
            WEB: '#8b5cf6',
            QUICK_BOOK: '#38bdf8',
            WALK_IN: '#f59e0b',
        };
        return `
            <div style="display:flex;flex-direction:column;gap:11px;">
                ${sources.map((s) => `
                    <div>
                        <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:5px;">
                            <span style="color:var(--sa-text-primary);font-weight:500;">${esc(getSourceLabel(s.source))}</span>
                            <span style="color:var(--sa-text-secondary);">${s.count} (${s.pct}%)</span>
                        </div>
                        <div class="sa-progress-track">
                            <div class="sa-progress-fill" style="width:${Math.max(5, s.pct)}%;background:${colors[s.source] || '#64748b'};"></div>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    renderHourlyHeatmap(hourly) {
        if (!hourly || hourly.length === 0) {
            return '<div style="font-size:12.5px;color:var(--sa-text-muted);padding:12px;background:rgba(8,11,18,0.45);border-radius:8px;">No hourly booking data yet.</div>';
        }
        const maxCount = Math.max(1, ...hourly.map((h) => h.count));
        return `
            <div style="display:grid;grid-template-columns:repeat(${hourly.length},minmax(0,1fr));gap:5px;align-items:end;height:82px;">
                ${hourly.map((h) => {
                    const pct = h.count === 0 ? 8 : Math.max(16, Math.round((h.count / maxCount) * 100));
                    const isPeak = h.count > 0 && h.count === maxCount;
                    const barBg = isPeak ? '#8b5cf6' : h.count > 0 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(148, 163, 184, 0.16)';
                    return `
                        <div title="${esc(h.label)}: ${h.count} bookings" style="display:flex;flex-direction:column;align-items:center;height:100%;justify-content:flex-end;gap:4px;">
                            <div style="width:100%;height:${pct}%;background:${barBg};border-radius:3px;"></div>
                            <span style="font-size:9.5px;color:${isPeak ? '#ddd6fe' : 'var(--sa-text-muted)'};">${h.hour}</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    renderCustomersTable(customers) {
        const q = this.customerSearch.trim().toLowerCase();
        const filtered = q
            ? customers.filter((c) => (c.name || '').toLowerCase().includes(q) || (c.phone || '').toLowerCase().includes(q))
            : customers;

        if (filtered.length === 0) {
            return `<div style="padding:28px 12px;text-align:center;font-size:12.5px;color:var(--sa-text-muted);background:rgba(8,11,18,0.45);border-radius:8px;">No matching customers found.</div>`;
        }

        return `
            <table class="sa-table">
                <thead>
                    <tr>
                        <th>Customer Name</th>
                        <th>Phone Number</th>
                        <th style="text-align:right;">Total Visits</th>
                        <th style="text-align:right;">No-Show Strikes</th>
                        <th>Last Appointment</th>
                        <th>Standing</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.slice(0, 100).map((c) => `
                        <tr>
                            <td style="color:var(--sa-text-primary);font-weight:500;">${esc(c.name || 'Guest Customer')}</td>
                            <td class="sa-mono" style="font-size:12px;">${esc(c.phone)}</td>
                            <td style="text-align:right;color:var(--sa-text-primary);font-weight:600;">
                                ${c.totalVisits}${c.totalVisits > 1 ? ' <span class="sa-badge sa-badge-violet" style="margin-left:4px;font-size:10px;">Repeat</span>' : ''}
                            </td>
                            <td style="text-align:right;color:${c.yearlyNoShowCount >= 2 ? '#fda4af' : 'var(--sa-text-secondary)'};">
                                ${c.yearlyNoShowCount} / 3
                            </td>
                            <td>
                                ${c.lastAppointmentAt ? formatDateShort(c.lastAppointmentAt) : '—'}
                                ${c.lastAppointmentStatus ? `<span style="color:var(--sa-text-muted);font-size:11px;margin-left:4px;">(${esc(c.lastAppointmentStatus)})</span>` : ''}
                            </td>
                            <td>
                                <span class="sa-badge ${c.isBookingBlocked ? 'sa-badge-rose' : 'sa-badge-emerald'}">
                                    <span class="sa-dot ${c.isBookingBlocked ? 'sa-dot-rose' : 'sa-dot-emerald'}"></span>
                                    ${c.isBookingBlocked ? 'Blocked' : 'Good'}
                                </span>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    }

    renderLogTabBody(recentAppointments, recentWhatsappFailures, recentErrorLogs) {
        if (this.activeLogTab === 'appointments') {
            if (recentAppointments.length === 0) {
                return '<div style="padding:28px 12px;text-align:center;font-size:12.5px;color:var(--sa-text-muted);background:rgba(8,11,18,0.45);border-radius:8px;">No recent appointments for this salon.</div>';
            }
            return `
                <table class="sa-table">
                    <thead>
                        <tr>
                            <th>Booking #</th>
                            <th>Customer</th>
                            <th>Service</th>
                            <th>Stylist</th>
                            <th>Scheduled Time</th>
                            <th>Booked Via</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${recentAppointments.map((a) => `
                            <tr>
                                <td class="sa-mono" style="color:var(--sa-text-primary);font-size:11.5px;">#${esc(a.appointmentNumber)}</td>
                                <td>
                                    <div style="color:var(--sa-text-primary);font-weight:500;">${esc(a.customerName)}</div>
                                    <div class="sa-mono" style="font-size:11px;color:var(--sa-text-muted);">${esc(a.customerPhone)}</div>
                                </td>
                                <td style="color:var(--sa-text-primary);">${esc(a.serviceName)}</td>
                                <td>${esc(a.stylistName)}</td>
                                <td>${formatDateShort(a.startAt)} · ${formatTime12h(a.startAt)}</td>
                                <td>${esc(getSourceLabel(a.source))}</td>
                                <td>
                                    <span class="sa-badge ${getStatusBadgeClass(a.status)}">
                                        <span class="sa-dot ${getStatusDotClass(a.status)}"></span>
                                        ${esc(a.status)}
                                    </span>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
        }

        if (this.activeLogTab === 'wa_failures') {
            if (recentWhatsappFailures.length === 0) {
                return '<div style="padding:28px 12px;text-align:center;font-size:12.5px;color:var(--sa-text-muted);background:rgba(8,11,18,0.45);border-radius:8px;">No recent WhatsApp delivery failures for this salon.</div>';
            }
            return `
                <table class="sa-table">
                    <thead>
                        <tr>
                            <th>Time</th>
                            <th>Recipient</th>
                            <th>Error Code</th>
                            <th>Failure Reason</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${recentWhatsappFailures.map((w) => `
                            <tr>
                                <td style="white-space:nowrap;">${formatDateTimeShort(w.createdAt)}</td>
                                <td class="sa-mono">${esc(w.phone)}</td>
                                <td class="sa-mono" style="color:#fda4af;">${esc(w.errorCode || 'ERR')}</td>
                                <td style="color:var(--sa-text-primary);">${esc(w.errorMessage || 'Delivery failed')}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
        }

        if (recentErrorLogs.length === 0) {
            return '<div style="padding:28px 12px;text-align:center;font-size:12.5px;color:var(--sa-text-muted);background:rgba(8,11,18,0.45);border-radius:8px;">No API errors recorded for this salon.</div>';
        }
        return `
            <table class="sa-table">
                <thead>
                    <tr>
                        <th>Last Seen</th>
                        <th>Severity &amp; Status</th>
                        <th>Endpoint</th>
                        <th>HTTP</th>
                        <th>Count</th>
                        <th>Error Message</th>
                    </tr>
                </thead>
                <tbody>
                    ${recentErrorLogs.map((e) => `
                        <tr>
                            <td style="white-space:nowrap;">${formatDateTimeShort(e.lastSeenAt)}</td>
                            <td>
                                <span class="sa-badge ${e.status === 'UNRESOLVED' ? 'sa-badge-rose' : 'sa-badge-emerald'}">
                                    <span class="sa-dot ${e.status === 'UNRESOLVED' ? 'sa-dot-rose' : 'sa-dot-emerald'}"></span>
                                    ${esc(e.severity)} · ${esc(e.status)}
                                </span>
                            </td>
                            <td class="sa-mono" style="font-size:11.5px;color:var(--sa-text-primary);">${esc(e.endpoint || e.errorType)}</td>
                            <td class="sa-mono">${e.statusCode || '—'}</td>
                            <td>${e.occurrenceCount}×</td>
                            <td style="max-width:340px;color:var(--sa-text-primary);">${esc(e.message)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    }

    attachEvents() {
        document.getElementById('btn-detail-back')?.addEventListener('click', () => this.onBack());
        document.getElementById('btn-detail-refresh')?.addEventListener('click', () => this.loadAndRender());

        document.querySelectorAll('.btn-detail-days').forEach((btn) => {
            btn.addEventListener('click', () => {
                const days = Number(btn.getAttribute('data-days'));
                if (days && days !== this.days) {
                    this.days = days;
                    this.loadAndRender();
                }
            });
        });

        document.getElementById('detail-customer-search')?.addEventListener('input', (e) => {
            this.customerSearch = e.target.value || '';
            const wrap = document.getElementById('detail-customer-table-wrap');
            if (wrap && this.analytics) {
                wrap.innerHTML = this.renderCustomersTable(this.analytics.customers || []);
            }
        });

        document.querySelectorAll('.btn-detail-log-tab').forEach((btn) => {
            btn.addEventListener('click', () => {
                const tab = btn.getAttribute('data-log-tab');
                if (!tab || tab === this.activeLogTab) return;
                this.activeLogTab = tab;
                document.querySelectorAll('.btn-detail-log-tab').forEach((b) => {
                    b.classList.toggle('is-active', b.getAttribute('data-log-tab') === tab);
                });
                const body = document.getElementById('detail-log-tab-body');
                if (body && this.analytics) {
                    body.innerHTML = this.renderLogTabBody(
                        this.analytics.recentAppointments || [],
                        this.analytics.recentWhatsappFailures || [],
                        this.analytics.recentErrorLogs || [],
                    );
                }
            });
        });
    }
}
