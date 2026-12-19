# Melody Shieh

This static Astro portfolio uses Bay Light, Public Sans and the Apricot palette. Both pages follow the visitor’s system color scheme on first load. The sun and moon button in the main navigation switches modes and carries the choice between pages. The only visual override is `?mode=light` or `?mode=dark`. Old design review URLs open the approved portfolio.

## Review the site

Open `review/Melody-Shieh.html` after a build. The single file includes the contact page, font, portrait, resume and four work samples. It works offline. LinkedIn and email still open their usual destinations.

## Development

Use Node 24 or later, npm, and a local Chrome installation. Set `CHROME_PATH` to the browser executable if automatic discovery fails.

```sh
npm ci
npm run dev
```

- Edit the career history, work samples, and quotes in `src/data/profile.ts`. The contact address follows the supplied resume.
- The opening section and navigation live in `src/components/Hero.astro`. The skyline and Salesforce Tower are drawn in `src/components/Bay.astro` and `src/components/Tower.astro`. Edit the day and night colors and bird movement in `src/styles/bay.css`.
- The figures and bio live in `src/pages/index.astro`. Scrolling and the About link use the same tower zoom in `src/scripts/approach.ts`. Reduced motion skips the zoom and the day/night animation.
- Edit the Apricot palette in `src/styles/base.css` and the Public Sans settings in `src/styles/typography.css`.
- The resume and project PDFs keep their original public paths under `public/assets/pdf/`. The responsive portrait files and social image are in `public/images/`.
- Public Sans is served locally from Fontsource. License text is in `public/font-licenses.txt`.

## Build and release

```sh
npm run build
npm run preview
```

Both `npm run build` and `npm test` run the scoring tests, type-check the project, render a fresh `dist/`, and run the browser and Lighthouse checks. Browser tests cover both themes, seven viewport widths, old review links, enlarged text, contact and mobile navigation, the five PDFs, full recommendations and the offline review copy.

All 14 Lighthouse reports must individually score **100 in performance, accessibility, best practices and SEO**. A lower or missing score, a redirect away from the tested URL or an audit error stops the build with a nonzero exit status. The checks use a fresh Chrome page per run, with no retries or averaging.

- Eight reports cover the built home and contact pages in light and dark mode using the standard mobile and desktop presets.
- Six reports cover the original Bay Light review URL ending in `#aboutme`. The checks run on both the Astro development server and the compiled site using mobile, desktop and a 1440 × 1209 desktop viewport. Both servers use temporary loopback ports.

Inspect `.audit/scores.json` for the results of the current run and open the matching HTML report in `.audit/` for diagnostics. A failing score also saves the raw Lighthouse JSON. Local measurements can vary with machine load, Chrome version and serving conditions.

Run `npm run audit` to repeat the browser and Lighthouse checks on the existing build. Use the npm scripts for builds and releases. The underlying Astro compiler only renders the static files.

### Netlify

The source branch uses `netlify.toml` to select Node 24, run `npm run build`, and publish only `dist/`. On a clean Netlify worker, verification installs the Chrome headless shell version pinned by Puppeteer if Chrome is missing. The same Lighthouse requirements apply to local and hosted builds.

### Client preview

Run `npm run stage:demo` to rebuild, verify and stage the `client-demo` branch under `.audit/bay-light/melodyshieh.com/`. This static branch serves two hosts. Netlify publishes the unmodified site from `build/`. GitHub Pages publishes the branch root under `/melodyshieh.com/` with rewritten URLs and a noindex directive. The former `/melodyshieh.com/designs/` link redirects to the selected homepage.

### Legacy Amazon S3 deployment

`npm run deploy -- --dry-run` rebuilds, runs the complete gate and lists the intended uploads without contacting S3.

`npm run deploy` requires the AWS CLI with credentials authorized for the existing melodyshieh.com bucket in us-west-1. It rebuilds and reruns all checks before uploading anything. It copies only the contents of `dist/`, publishes index.html last, and leaves unrelated S3 objects in place. The review bundle and audit files stay local. Credentials belong in the standard AWS CLI configuration, outside this repository.
