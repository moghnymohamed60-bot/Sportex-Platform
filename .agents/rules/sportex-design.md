# Sportex design rules

Match the Figma frame before you move on. File `GyFUZa36DBlcj0dSyuaWJn`, page `0:1`, frames 1440 px wide.
Read each frame (`get_design_context`, `get_screenshot`) before building it. Its code is a reference; rebuild it as clean components.

## Tokens

| Token               | Hex               | Use                                                       |
| ------------------- | ----------------- | --------------------------------------------------------- |
| navy                | #10182D           | Headings, dark cards, staff header, text                  |
| blue                | #176BFF           | Primary buttons, links, active states                     |
| ink                 | #1257D6           | Pressed state; blue text on the page background           |
| lime                | #B7F34A           | Accent, only on navy or blue. Text on lime is always navy |
| bg                  | #F4F7F8           | Page background                                           |
| steel               | #56647A           | Secondary text, only on pure white cards                  |
| tint                | #E7F0FF           | Blue tint backgrounds                                     |
| limeTint / limeDark | #EAF9CC / #3F5F00 | Success chips                                             |
| red / redTint       | #B42318 / #FDECEA | Errors, cancel, medical hold                              |
| border              | #DDE4EA           | Card borders                                              |

Use tokens only. No raw hex values in components.

## Type and shape

- Font: Cairo through `next/font`.
- Cards: radius 16, 1 px border, soft shadow.
- Button labels on blue, navy or red are pure white.
- Logo: the Track Loop logo from `assets/brand/`. Slogan: "Your club. One loop."

## Building

- Shared components live in `src/components/ui`. Build each once.
- Frames that differ only in data are one data-driven page.
- All strings go in the i18n file. English now, Arabic later.
- Use logical CSS properties (`ms-`, `pe-`, `start-`), never left or right, so RTL works.
- Every page works at 390, 768 and 1440 px.
- Screenshot the running page beside its Figma frame and fix visible differences.
- Change the look only for the fixes in section 11 of the brief or a decision in `docs/IMPLEMENTATION_PLAN.md`.
