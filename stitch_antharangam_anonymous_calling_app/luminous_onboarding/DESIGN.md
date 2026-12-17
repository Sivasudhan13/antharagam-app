---
name: Luminous Onboarding
colors:
  surface: '#fcf8ff'
  surface-dim: '#dad6ff'
  surface-bright: '#fcf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f6f2ff'
  surface-container: '#efebff'
  surface-container-high: '#e9e5ff'
  surface-container-highest: '#e3dfff'
  on-surface: '#181445'
  on-surface-variant: '#4a4455'
  inverse-surface: '#2d2a5b'
  inverse-on-surface: '#f3eeff'
  outline: '#7b7487'
  outline-variant: '#ccc3d8'
  surface-tint: '#732ee4'
  primary: '#630ed4'
  on-primary: '#ffffff'
  primary-container: '#7c3aed'
  on-primary-container: '#ede0ff'
  inverse-primary: '#d2bbff'
  secondary: '#674bb5'
  on-secondary: '#ffffff'
  secondary-container: '#ab8ffe'
  on-secondary-container: '#3f1e8c'
  tertiary: '#4f4e56'
  on-tertiary: '#ffffff'
  tertiary-container: '#67666e'
  on-tertiary-container: '#e8e5ef'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#eaddff'
  primary-fixed-dim: '#d2bbff'
  on-primary-fixed: '#25005a'
  on-primary-fixed-variant: '#5a00c6'
  secondary-fixed: '#e8ddff'
  secondary-fixed-dim: '#cebdff'
  on-secondary-fixed: '#21005e'
  on-secondary-fixed-variant: '#4f319c'
  tertiary-fixed: '#e4e1eb'
  tertiary-fixed-dim: '#c7c5cf'
  on-tertiary-fixed: '#1b1b22'
  on-tertiary-fixed-variant: '#46464e'
  background: '#fcf8ff'
  on-background: '#181445'
  surface-variant: '#e3dfff'
typography:
  display:
    fontFamily: Plus Jakarta Sans
    fontSize: 44px
    fontWeight: '700'
    lineHeight: 52px
    letterSpacing: -0.02em
  display-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
    letterSpacing: -0.015em
  headline-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 26px
    fontWeight: '600'
    lineHeight: 34px
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 30px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 24px
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 20px
  label-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 15px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0.01em
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
  label-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.03em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  gutter-mobile: 1rem
  margin: 3rem
  margin-mobile: 1.25rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.5rem
---

## Brand & Style

This design system expresses an inviting, ethereal, and hyper-refined digital arrival experience. Targeted at contemporary users embarking on digital workflows, creative tools, or premium consumer platforms, it trades cold utilitarian conventions for soft warmth, spatial clarity, and effortless calm.

The visual style blends **Soft Minimalism** with delicate **Tonal Layering**. Generous white and tinted negative space prevents cognitive overload during initial setup or orientation, while vibrant lavender accents gently guide intent without aggressive visual friction. The interface evokes a sense of quiet clarity, technological sophistication, and optimistic progression.

## Colors

The palette balances airy, light-reflective surfaces with high-clarity slate-purple typography and rich violet interactive triggers:

- **Primary (`#7C3AED`)**: The primary call-to-action anchor, used for decisive next steps, active indicators, and high-priority selections. Its lighter step (`#8B5CF6`) serves active hover and focused states.
- **Secondary (`#A78BFA`)**: Applied to supporting progress tracks, subtle decorative highlights, and tertiary badges.
- **Tertiary (`#F3F0FA`)**: A soft lavender tint for surface elevations, card fills, input backing, and unselected component containers.
- **Neutral (`#1E1B4B`)**: Deep slate-purple serving as the primary text and icon fill, offering maximum legibility and softer contrast than harsh pure black.
- **Surface Canvas (`#FBFBFE`)**: The foundational off-white ground plane with a fractional cool-violet tint.
- **Subtle Outline (`#E9E5F5`)**: Low-contrast border color for defining interactive perimeters and quiet structural separations.

## Typography

The design system utilizes **Plus Jakarta Sans** across all typographic tiers. Its clean geometric underpinning combined with friendly, sculpted apertures provides the exact blend of warmth, legibility, and modern authority necessary for an welcoming onboarding sequence.

- **Display & Headlines:** Tightly tracked headings create crisp structure and impact at the top of welcoming viewports.
- **Body Copy:** Set with generous line-height to make introductory instructions and feature highlights effortless to scan.
- **Labels:** Medium-to-bold weights guarantee legible inputs, progress step counts, and action badges without requiring oversized visual footprints.

## Layout & Spacing

The layout operates on an 8pt spatial cadence structured around focused, single-purpose orientation tasks:

- **Grid Strategy:** On desktop viewports (≥1024px), a centered 12-column grid or single centered 640px stage card anchors the welcome experience to eliminate eye strain. On mobile (<768px), views reflow to a fluid single-column format with vertical flow and sticky bottom action drawers.
- **Margins & Gutters:** Generous default margin buffers (`margin`: 3rem) ensure the onboarding stage never crowds the browser edges. In compact mobile viewports, margins reduce to `1.25rem` to prioritize touch surface real estate.
- **Vertical Spacing:** Generous whitespace between illustration/hero graphics and instructional copy (`space-xl`) prevents visual clutter, allowing users to absorb one decision at a time.

## Elevation & Depth

Visual hierarchy relies on soft ambient light and tinted perimeter lines rather than heavy drop shadows:

- **Level 0 (Base Canvas):** Raw background surface (`#FBFBFE`). No elevation or border.
- **Level 1 (Card & Content Blocks):** Elevated with a subtle boundary (`1px solid #E9E5F5`) and an ultra-diffused, tinted ambient glow: `0 8px 30px -4px rgba(124, 58, 237, 0.04)`.
- **Level 2 (Interactive Floating Elements & Focus Modals):** Accentuated by subtle depth: `0 16px 40px -6px rgba(30, 27, 75, 0.06), 0 0 0 1px #E9E5F5`.
- **Focus & Selection:** Selected options dispense with dark shadows entirely, instead activating a primary tinted ring: `0 0 0 2px #7C3AED`.

## Shapes

The interface adopts a cohesive rounded form factor:
- **Base Components (Inputs, Buttons, Feature Badges):** Standardized with `0.5rem` (`rounded`) corners.
- **Containers & Selection Tiles:** Enclosed with `1rem` (`rounded-lg`) curvature to frame options with approachable softness.
- **Pills & Indicators:** Step badges, progress pills, and avatar anchors use complete circular rounding (`9999px`).

## Components

### Buttons
- **Primary:** Filled with `#7C3AED`, `#FFFFFF` label text, `rounded` border radius. Height is 48px to ensure comfortable tap targets. Hover shifts background to `#8B5CF6`. Active state scales subtly to `0.99`.
- **Secondary / Ghost:** Transparent fill, `1px solid #E9E5F5`, text `#1E1B4B`. Hover transitions surface to `#F3F0FA`.

### Input Fields
- Enclosed with a 1px border in `#E9E5F5` on `#FFFFFF` or `#F3F0FA` background.
- Focus swaps the perimeter to `#7C3AED` with an auxiliary `0 0 0 3px rgba(124, 58, 237, 0.12)` halo. Text is styled with `body-md` in `#1E1B4B`. Placeholder text uses `#7C3AED` at 40% opacity.

### Selection Cards & Tiles
- Onboarding choices (roles, preferences, interests) sit inside `#FFFFFF` cards with `#E9E5F5` borders.
- Hover changes the border to `#A78BFA`.
- Selected state turns the border to `2px solid #7C3AED`, while filling the card interior with `#F3F0FA`.

### Checkboxes & Radio Buttons
- Custom circular radios and rounded checkboxes with 20px diameters. Inactive borders use `#E9E5F5`. Checked states fill with `#7C3AED` featuring a crisp white checkmark or inner dot.

### Stepper & Progress Indicators
- Horizontal pill segment tracks (`space-xs` gap between steps).
- Unfilled segments utilize `#E9E5F5`, active steps animate to `#7C3AED`, and completed steps rest at `#A78BFA`.