# Maintaining

Notes for whoever publishes releases or deploys this project.

## Releasing the extension
1. Bump `version` in `extension/manifest.json`.
2. Build and zip it:
   ```sh
   npm run pack:ext      # -> dist-ext/elevation-band-extension-v<version>.zip
   ```
   The zip holds `manifest.json`, `content.js` and `icons/` at its top level.
3. Publish a GitHub release with the zip attached, for example:
   ```sh
   gh release create v<version> dist-ext/elevation-band-extension-v<version>.zip --title "v<version>" --notes-file notes.md
   ```

The listing text and screenshots live in [`extension/README.md`](../extension/README.md) and [`docs/screenshots/`](screenshots/).
Icons are in `extension/icons/` (`icon.svg` is the source).

## Deploying the web app (GitHub Pages)
The site is built and published by `.github/workflows/deploy.yml` on every push to `main`. To deploy a fork:
push to `main`, then set **Settings -> Pages -> Source** to "GitHub Actions". The Vite `base` is `./`, so it works under any repo name.

The privacy policy is `public/privacy.html`, served at <https://biochaos.github.io/elevationOverlay/privacy.html>.
If the software's data handling changes (new network requests, new stored data), update it.

## Working on the extension
- In the browser console on a RideWithGPS page, `window.__elevband` exposes the current map (`.map`) and settings (`.settings`).
- The map is located through React internals (`extension/src/findMap.ts`) and the panel's default position uses a `_mapCol_`
  CSS-module class; these are the most likely things to break if RideWithGPS changes its front end.
- Settings are stored in `localStorage` under `elevband-settings`.
