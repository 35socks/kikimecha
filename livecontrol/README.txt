LiveControl website. Plain HTML, CSS and JS with no build step.

Open index.html in a browser, or upload this folder to any static host.

Files
  index.html   page content
  style.css    all styling
  demo.js      the interactive demo in the hero
  script.js    release lookup, setup tabs and checklist, copy buttons, nav
  assets/      app icon and the self-hosted DM Sans + Space Mono fonts (SIL Open Font License),
               the same typefaces as the app. Interface icons are an inline Font Awesome Free
               SVG sprite at the top of index.html (CC BY 4.0).

Look
  The page uses the app's Midnight theme and components (header and menu bar,
  setlist rows, transport bar). The hero demo is a working copy of the app's
  phone view: setlist, +LOOP, a looping note between songs, Stop after song,
  the in-ear mixer, Performance view and Comms.

Downloads
  Links point at https://github.com/35socks/LiveControl/releases (V3.0.0).
  On load, script.js asks the GitHub API for the latest release and updates the
  version, size and download links. If that fails, the built-in V3.0.0 link is used.
  To change the repo, edit REPO at the top of script.js and the hrefs in index.html.
