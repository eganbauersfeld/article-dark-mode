# Dark Mode for Articles

A small button appears in the bottom corner of white pages. Click it and the page goes dark. Photos keep their true colours.

## Install
1. Download [article-dark-mode.zip](https://github.com/eganbauersfeld/article-dark-mode/releases/latest/download/article-dark-mode.zip) and unzip it somewhere permanent.
2. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `article-dark-mode` folder.
4. Reload any tabs that were already open.

## Use
- **Corner button** or `Alt+Shift+K`: turn this page dark, or back. Pages that are already dark get no button.
- **Small x on the button**: never show it on this site.
- **Extension icon**: make a site always dark, undo a "never", or have articles go dark on their own.

Google Docs, Sheets and Slides are skipped. PDFs, embedded frames and the Chrome Web Store can't be darkened by this extension.

## How it works
- `src/detect.js` decides whether a page is an article and whether it is already dark.
- `src/button.js` is the corner button.
- `src/dark.js` reads the colours each element ends up with, remaps them and writes them to its own stylesheet. It repeats this for parts of the page that change.
- `src/color.js` holds the colour curves (`CURVES`).
- `src/background.js` fetches images so `dark.js` can spot dark drawings on transparent backgrounds (equations, logos) and flip them.

It collects nothing. Its only network requests re-fetch PNG, GIF and SVG images already on the page, without cookies, to check whether they are dark drawings. Printing uses the original colours.
