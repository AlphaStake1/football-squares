# Sports icons and badges · Design assignments

**Concept review.** Use these instructions to plan the next design pass. Keep the free game playable without extra steps. Preserve the existing cast, six club crests, three flag patches and earned pins. All design options here remain open. This handoff requests recommendations. It grants no authority to publish changes.

## Shared direction

Aim for recognizable football souvenirs. Explore a sewn varsity patch, a game ball with laces, an end-zone pennant and a short pair of goalposts. Show two finishes on the same silhouette. Make a flat version easy to recognize on a phone. Try a more substantial finish for a selected keepsake, with an inset enamel field, graphite recess, satin metal rim and a single highlight from the upper left. Keep the club crest, activity badge and connection status visually different. A medal never indicates identity, moderator power or better odds.

Start with the board's warm paper `#FFFDF7`, ink `#202442`, sky `#D6E9F6` and violet `#5545B8`. Check the room at night `#0E192A` and on a shell panel `#132238` with sea `#86E1D2` and restrained gold `#F4C86B`. Keep the current text hierarchy. Avoid lime green, generic casino imagery, weapons, fantasy ranks, copied logos, league marks or baked-in text.

| Surface | Study size in CSS pixels | What to check |
| --- | ---: | --- |
| Navigation | 20–24 | One bold shape, accessible label, at least a 44 px touch target. No awards in open squares. |
| Shared 10×10 flag | Actual cell size on a 320 px screen | One symbol, no thin details or external requests per patch. |
| Leader selector | 34–38 | Crest, club name, alias and short code stay together. Test two identical names and crests. |
| Patch picker and Locker | 32–48 | Keep the silhouette flat and the selected state legible in grayscale. |
| Milestone and selected award | 72–96, detail 128–160 | Let a single bevel or ribbon carry the extra detail. Try a simple close-up if depth adds cost. |

## Three separate assignments

**Gemini · Visual family.** Compare a varsity patch direction with a restrained enamel direction using the same game ball, pennant and uprights. Explain what stays visible at 24 px, how one feat might progress and what could be removed for the 10×10 flag. Use [current motifs and crests](../public/play/clubhouse-art.mjs) for continuity. Return descriptions, a color and sizing table, safe areas, file formats and a preferred direction.

**Claude · Layout and access.** Work through [Lounge and navigation](../public/play/clubhouse-nav.mjs), [Clubhouse](../public/play/clubhouse.mjs) and [Locker](../public/play/studio-locker.mjs). Compare a compact flat list and a larger detail view at 390 and 1280 px. Return placement, keyboard focus, labels, tap target, clipping and loading rules. Protect the quick path to finding confirmed squares. Note anything that would shift while a patch arrives.

**Grok · Independent alternative and review.** Propose your own sports treatment before reading the other recommendations. Compare each placement with the existing game, test the [two-device flow](LIVE-CLUBHOUSES.md), check confusing authority signals, and challenge unnecessary complexity. Return up to five findings, the smallest useful corrections, evidence and a keep, simplify or defer decision for each size. Leave unmeasured outcomes open.

## Cost and quality checks for a future implementation

- Target zero extra award downloads or requests on the board. Favor reusable, static SVG symbols with explicit dimensions. Avoid runtime 3D, per-frame effects, external fills, filter stacks and continuous animation.
- Provisional transfer budgets are 2 KiB per flat SVG, 8 KiB per dimensional SVG and 32 KiB for the first visible row. Test a single transparent WebP under 35 KiB for an especially detailed 320 px close-up, loaded on demand. These targets still need validation against actual files.
- Compare the same screen with each finish. Run five cold and five warm visits. Record browser, device, throttling, bytes, requests, median reveal time, layout shift and slow frames during ten seconds of scrolling and a patch update. Distinguish browser emulation from a physical phone.
- Inspect 320, 390, 768 and 1280 px, both backgrounds, 200% zoom, grayscale, reduced motion, a full flag and duplicate club names. Target 3:1 contrast on meaningful shapes and 4.5:1 on small text. Provide a text equivalent for every achievement.
- Simplify if a choice adds board traffic, displaces a control, causes visible stutter or adds over 100 ms to the median reveal. Keep repeated icons flat and reserve the extra detail for the selected item if needed.

Use synthetic examples. Never include invitations, browser data or unreviewed third-party artwork in a handoff. Separate observations from design proposals. Return to the [design handoff](DESIGN-HANDOFF.md) for the gameplay and review boundaries.
