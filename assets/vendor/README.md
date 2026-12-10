# Self-hosted reading dependencies

These files are deployed with the site; readers do not contact an external font, CSS, or math CDN.

- `tufte/`: `tufte-css@1.8.0`, original minified CSS, ET Book fonts and MIT license from the npm release. SHA-512 of the release archive: `ZxL1CpgSfoafR885HLUi7lHuM7sIMrhokM4xC6ySKERJsOwnAB1Ag4bMQUveS1G9xr56VKFxP5APMRVGhoE4VQ==`.
- `mathjax/`: `mathjax@3.2.2`, unmodified `es5/` distribution and Apache-2.0 license from the npm release. SHA-512 of the release archive: `Bt+SSVU8eBG27zChVewOicYs7Xsdt40qm4+UpHyX7k0/O9NliPc+x77k1/FEsPsjKPZGJvtRZM1vO+geW0OhGw==`.

MathJax loads `tex-svg.js` only on Markdown pages with formulas. The other components remain available for TeX extensions, accessibility and the math context menu; they are not all loaded on page open. Update these directories from a versioned upstream package and retain the licenses.
