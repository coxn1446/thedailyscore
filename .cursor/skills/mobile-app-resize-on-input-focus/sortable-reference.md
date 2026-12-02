# Sortable reference — mobile keyboard clearance

Canonical implementation: **`/Users/williamnash/Desktop/Coding/Repos/sortable/src/components/lists/CreateListForm.js`**

## Related shell config

| File | Role |
|------|------|
| `src/utils/NativeContext.js` | `KeyboardResize.None`, `Keyboard.setScroll({ isDisabled: true })`, keyboard visibility Redux flags |
| `src/components/App.js` | `<main className="... overflow-y-auto">` scroll container |
| `src/index.css` | `html.capacitor-native` height chain; 1rem inputs; safe-area |
| `capacitor.config.ts` | `Keyboard.resize: 'none'` |

## Exported test helpers

From `CreateListForm.js`:

- `findScrollContainer(element)`
- `scrollInputToTopOfScrollContainer(input, offsetPx?)`

## Tests

`src/tests/CreateList.test.js` — mobile slideshow section:

- No auto-focus / no error on slide entry
- Spacer on slide 2 (description) and slide 3 (items)
- Finish guard + `waitForMobileFinishReady`
- Scroll helper unit test

## Slide mapping

| Slide | Index | Keyboard step? | Fields |
|-------|-------|----------------|--------|
| Name your list | 0 | No | Title only |
| Describe your list | 1 | Yes | Description textarea + public toggle (toggle excluded) |
| What do you want to rank? | 2 | Yes | Items textarea + exclude label input |

## Architecture note

Document significant additions in `documentation/ARCHITECTURE.md` when landing in Sortable repo.
