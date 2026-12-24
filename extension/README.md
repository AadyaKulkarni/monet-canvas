# Monet Cursor

Paint over any web page in Chrome. Brushwork only: this is hand-written code (`web/src/engine/strokes.ts`), with no neural network.

![Water lilies painted over an article](../docs/monet-cursor.png)

## Load it

1. In `web/`, run `npm install`, then `npm run build:extension`.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension/dist` folder.
4. Pin Monet Cursor from the puzzle-piece menu, open any normal web page and click the icon.

Click the icon again, press Esc or use **Turn off** to get the page back. The painting stays until the tab reloads. **Save** gives you the painting alone, on a transparent background.

## Permissions

- `activeTab`: use the current page, only after you click the icon.
- `scripting`: add the painting layer to that page.

It cannot see other tabs, and it sends nothing anywhere.

## Limits

- The painting is fixed to the window and does not scroll with the page.
- Chrome does not allow extensions on its own pages or the Web Store.
