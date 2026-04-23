# WorkFocus

WorkFocus is a Chrome extension that helps keep work sessions focused by blocking distracting websites during scheduled hours.

The extension lets you define a work window, choose which sites to block, and use a limited number of short break sessions when you need temporary access.

## What It Does

- Blocks selected websites during your configured work hours
- Shows a popup with the current focus state and the next schedule change
- Supports a daily pool of break credits for short free-time sessions
- Redirects blocked pages to a dedicated screen with options to retry or start a break
- Stores settings and session state with Chrome extension storage

## Stack

- React
- TypeScript
- Tailwind CSS
- Vite
- Chrome Extension Manifest V3

## Development

Install dependencies:

```bash
npm install
```

Start a watch build:

```bash
npm run dev
```

Create a production build:

```bash
npm run build
```

Run type checking:

```bash
npm run typecheck
```

## Load In Chrome

1. Run `npm run build`.
2. Open `chrome://extensions`.
3. Enable Developer mode.
4. Click `Load unpacked`.
5. Select the `dist` folder.

## Project Structure

- `src/background` contains the service worker and blocking logic
- `src/components` contains the React UI components
- `src/popup`, `src/options`, and `src/blocked` contain the extension entry points
- `src/lib` contains shared scheduling, storage, and session utilities
