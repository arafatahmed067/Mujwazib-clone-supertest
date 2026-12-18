# Design
## Logo
Five rounded strokes, width 8 on a 64 grid, forming an M; the centre stroke is the accent. Masters in assets/brand: symbol, logo-on-light, logo-on-dark, logo-mono, app-icon. Keep clear space of one stroke width. Do not stretch or add effects. The inline copy is in js/modules/icons.js.
## Themes
Tokens at the top of css/app.css: bg, surface, raised, text, muted, accent, on, line and four hero colours. Emerald Night (default), Warm Ivory, Olive Earth.
## 0.12.0 palette
Emerald Night: deep green-black with warm gold. Warm Ivory: cream paper with deep emerald. Olive Earth: sand with olive and gold. Extra tokens: `--glow`, `--shadow`, and `--ease` for motion. All text pairs are at least 4.5:1 and checked by the axe scan in tests/smoke.py. The Quran mini player is a floating card (z-index 30, above navigation, below toasts and dialogs).
## Type
Noto Serif Bengali for headings, Hind Siliguri for text, both bundled.
## Layout
Home: hero with reminder, empty calendar preview, area tiles. Sidebar on wide screens, bottom bar and two-column tiles under 800px. Touch targets 44px or more, visible focus, reduced motion respected.
