# Chaski · Design System

## Scene Sentence & Theme
Engineers and platform operators checking service health, pipeline gates, evidence bundles, and delivery metrics on 14 to 27 inch screens during daytime office hours or evening incident triage. Both **Chaski · Día** (light) and **Chaski · Noche** (dark) are first-class modes with full WCAG AA contrast (>= 4.5:1 for normal text, >= 3:1 for UI controls and large text).

## Color Strategy: Restrained (OKLCH)
All neutrals are tinted subtly toward Chaski's warm earth (light) and deep coastal ink (dark). Pure `#000000` and `#ffffff` are avoided.

### Light Mode (`Chaski · Día`)
- App canvas (`--chaski-bg`): `oklch(0.975 0.008 75)`
- Elevated surface (`--chaski-surface`): `oklch(0.992 0.004 75)`
- Subtle surface (`--chaski-surface-subtle`): `oklch(0.952 0.011 75)`
- Border subtle (`--chaski-border`): `oklch(0.892 0.014 75)`
- Border strong (`--chaski-border-strong`): `oklch(0.795 0.018 75)`
- Text primary (`--chaski-text`): `oklch(0.245 0.032 232)`
- Text muted (`--chaski-muted`): `oklch(0.455 0.022 232)`
- Primary action (`--chaski-primary` / hover): `oklch(0.515 0.145 36)` / `oklch(0.455 0.140 36)`
- Secondary accent (`--chaski-accent`): `oklch(0.495 0.105 174)`

### Dark Mode (`Chaski · Noche`)
- App canvas (`--chaski-bg`): `oklch(0.195 0.024 232)`
- Elevated surface (`--chaski-surface`): `oklch(0.242 0.026 232)`
- Subtle surface (`--chaski-surface-subtle`): `oklch(0.278 0.028 232)`
- Border subtle (`--chaski-border`): `oklch(0.345 0.026 232)`
- Border strong (`--chaski-border-strong`): `oklch(0.445 0.028 232)`
- Text primary (`--chaski-text`): `oklch(0.955 0.008 75)`
- Text muted (`--chaski-muted`): `oklch(0.775 0.018 220)`
- Primary action (`--chaski-primary` / hover): `oklch(0.685 0.145 38)` / `oklch(0.735 0.135 38)`
- Secondary accent (`--chaski-accent`): `oklch(0.785 0.115 172)`

### Semantic Status Tokens
- `ok` (PASS / HEALTHY / VERIFIED / REAL_LOCAL): jade tinted surface + high-contrast jade ink
- `warn` (PENDING / CONSULTANDO / RESTORING): amber tinted surface + dark amber/warm gold ink
- `danger` (FAIL / ERROR / ESCALATED / DLQ): terracotta-red tinted surface + high-contrast red ink
- `sim` (SIMULATED): cool slate-violet tinted surface + neutral ink, always visually distinct from `ok`

## Typography
- Primary family: `'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif`
- Monospace (SHAs, digests, branches, correlation IDs): `'JetBrains Mono', ui-monospace, SFMono-Regular, Consolas, monospace`
- Fixed `rem` scale (ratio ~1.18):
  - Page title `h1`: `1.625rem` (26px), weight `700`, line-height `1.2`
  - Section title `h2`: `1.1875rem` (19px), weight `700`, line-height `1.3`
  - Subsection `h3`: `0.975rem` (15.6px), weight `650`, line-height `1.35`
  - Body: `0.9125rem` (14.6px), line-height `1.55`, max-width `70ch` for prose
  - Caption / metadata: `0.8125rem` (13px), line-height `1.45`
- Numeric metrics use `font-variant-numeric: tabular-nums`.

## Components & Spacing
- Every interactive control (`.chaski-btn`, `.chaski-input`, `.chaski-select`, `.chaski-textarea`, `.chaski-checkbox`) has explicit default, hover, focus-visible (2px ring with offset), active, and disabled states.
- Minimum interactive height: `38px` desktop, `44px` mobile (`@media (max-width: 720px)`).
- Consistent border radius: `10px` panels/cards, `8px` inputs/buttons, `999px` status pills.
- Motion: `150ms–180ms cubic-bezier(0.22, 1, 0.36, 1)` on state changes only. Respect `prefers-reduced-motion: reduce`.
