# DESIGN.md — AI Fake News Detector

## 1. Aesthetic Direction: Broadsheet Forensics Desk
This interface rejects generic "AI-generated" SaaS clichés (dark neon radial glows, purple/cyan gradients, blurred glass cards, floating pill clusters). Instead, it is modeled after investigative journalism desks (ProPublica, Reuters Graphics, The Economist) and Swiss typographic grids:
- **Editorial authority** over decorative flair.
- **Hairline rules (`1px solid`)** and structural whitespace over drop shadows and glassmorphism.
- **Both themes first-class:** Defaults to warm archival paper (`#FAF8F4`) with an intentional charcoal-ink dark mode (`#111110`), persisted in `localStorage`.

## 2. Anti-Slop Directives
- **Zero decorative background grids, radial glow blobs, or multi-color button gradients.**
- **Strict 1-accent discipline:** Terracotta proofreader ink (`#B93822` light / `#E06C53` dark) for active controls and editorial markers; high-contrast neutral ink for primary actions.
- **Semantic verdict tones only where meaningful:** Forest (`#157347`), Ochre (`#B45309`), Crimson (`#B91C1C`).
- **Tabular numbers (`font-variant-numeric: tabular-nums`)** on every score, confidence percentage, word count, and latency metric.
- **Compact architectural corners:** `6px`–`8px` radius for panels and inputs; no oversized `16px+` pill cards.

## 3. Color Tokens

| Token | Light (Default) | Dark |
|---|---|---|
| `--bg` | `#FAF8F4` | `#111110` |
| `--surface` | `#FFFFFF` | `#181816` |
| `--surface-subtle` | `#F2EFE9` | `#21211E` |
| `--border` | `#E2DDD3` | `#2D2D29` |
| `--border-strong` | `#C7C0B3` | `#40403A` |
| `--text` | `#161614` | `#F2F0EA` |
| `--text-muted` | `#57544D` | `#A3A096` |
| `--text-dim` | `#848076` | `#737067` |
| `--accent` | `#B93822` | `#E06C53` |
| `--btn-primary-bg` | `#161614` | `#F2F0EA` |
| `--btn-primary-text` | `#FAF8F4` | `#111110` |

## 4. Typography
- **Display / Editorial Headlines / Verdict Score:** `Newsreader` (serif, tight `-0.02em` tracking).
- **UI & Body:** `Inter` (`15px`–`16px`, `1.6` line height, max measure `~68ch` on prose).
- **Metadata & Telemetry:** `JetBrains Mono` (`11.5px`–`13px`, uppercase kickers with `0.07em` tracking).

## 5. Motion & Loading
- **Pipeline Loading Experience:** Multi-stage investigation tracker (`01` Ingestion → `02` Linguistic Forensics → `03` Hydrogen Claim Decomposition → `04` Credibility Index) with live tabular elapsed timer and quiet skeleton dossier lines.
- **Restrained transitions:** `150ms`–`220ms` border/color transitions; respect `prefers-reduced-motion`.
