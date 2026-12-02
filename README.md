# AstraCAD — cinematic site

Single-page, scroll-driven WebGL site for AstraCAD (Text → CAD for SOLIDWORKS).

- `npm run dev` — dev server on http://localhost:5288
- `npm run build` — static output in `dist/` (deploy anywhere: GitHub Pages, Vercel, Netlify)

Stack: Three.js (physical glass with dispersion + iridescence, custom dissolve/scan shaders,
bloom + chromatic-aberration post), GSAP ScrollTrigger, Lenis smooth scroll, SVG
displacement-map "liquid glass" (Chromium; frosted-glass fallback elsewhere).

Files:
- `src/scene.js` — 3D stage; reads the shared state `S` every frame.
- `src/main.js` — scroll keyframes (`K`) that drive `S`, section animations, interactions.
- `src/liquid-glass.js` — per-element refraction filters.
- `src/blueprints.js` — procedural gallery drawings (real NACA 2412 math, true 4:1 planetary).

The sign-up form has no backend: it says so to the visitor. Wire it to a list provider in
`src/main.js` (`#signup` submit handler) before launch.
