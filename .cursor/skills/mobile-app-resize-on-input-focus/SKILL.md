---
name: mobile-app-resize-on-input-focus
description: >-
  Keeps focused inputs and composers above the mobile keyboard under
  KeyboardResize.None. Use when the keyboard covers a form field, comment box,
  chat composer, or wizard slide; when a comment list disappears behind the
  keyboard; or when wiring visualViewport clearance, docked composers, or
  Capacitor keyboard listeners.
---

# Mobile app resize on input focus

## Problem to solve

On **Capacitor iOS** with **`KeyboardResize.None`**, the keyboard **overlays** the WebView instead of shrinking layout. Focused inputs near the bottom get covered. Comment and chat lists often vanish behind the keyboard too. **Do not** resize `#root` / the whole app — add **local scroll room**, **scroll the field into view**, or **dock the composer** above the keyboard inside the existing scroll container (usually `<main>`).

## Prerequisites (app shell)

- Capacitor Keyboard: **`Keyboard.setResizeMode({ mode: KeyboardResize.None })`** and often **`Keyboard.setScroll({ isDisabled: true })`** on iOS (see project `NativeContext`).
- Page scroll lives in a **dedicated overflow container** (`overflow-y-auto` on `<main>`), not on `body`.
- Inputs use **`font-size: 1rem`** (or ≥16px) to avoid WKWebView focus zoom.

## Pattern overview

On mobile-only views (`md:hidden` or native-only), pick one:

**A. Form / wizard field (spacer + scroll)**

1. **Bottom clearance spacer** below the form/card — height = keyboard overlap, **smooth expand** on focus, **instant collapse** on blur.
2. **Smooth scroll** the focused `input`/`textarea` to the **top of the scroll container** (small top offset, e.g. 16px).
3. **No auto-focus** when entering a step/slide — prevent stray focus from unmounting buttons.
4. **Explicit user intent** — only activate clearance after `pointerdown` on a text field (or after entry guard expires for keyboard Tab users).

**B. Comment / chat composer (pinned + dock above keyboard)**

Use this when a **message or comment list** must stay readable while typing. Do **not** only scroll the field to the top of `<main>` — that hides the list.

1. Pin the composer under the scroll pane (fill-height column: scrollable body + `shrink-0` composer) so it stays in view and sits after the last item when scrolled to the end.
2. Measure keyboard height with `visualViewport` and `@capacitor/keyboard` (same helpers as A).
3. While focused, set the composer to `position: fixed` with `bottom` from `composerBottom(form, keyboardHeight)`.
4. Add matching `paddingBottom` on the scroll pane so the last items clear the lifted composer.
5. On blur, clear fixed positioning and list padding immediately.
6. Keep `scrollFocusedField: false` on the clearance hook so the list is not yanked away.
7. **Post/Send** uses `keepKeyboardForPointerSelect` + restore-focus so submitting does not dismiss the keyboard.
8. **First outside tap** while focused: capture-phase `pointerdown` that `preventDefault` + `stopPropagation` and blurs the field — dismiss the keyboard only; do not activate controls under the tap.

## Constants (tune per app)

| Constant | Typical value | Purpose |
|----------|---------------|---------|
| `FALLBACK_KEYBOARD_CLEARANCE_PX` | `320` | Spacer until real keyboard height is known |
| `SCROLL_CONTAINER_TOP_OFFSET_PX` | `16` | Gap below scroll container top when pinning input |
| `KEYBOARD_SLIDE_ENTRY_FOCUS_GUARD_MS` | `100` | Ignore programmatic focus right after step entry |
| `MOBILE_FINISH_GUARD_MS` | `300` | Disable primary action after step change (click-through) |

## Pure helpers (colocate or extract)

```javascript
function measureKeyboardClearance() {
  const viewport = window.visualViewport;
  if (!viewport) return 0;
  return Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
}

function findScrollContainer(element) {
  let node = element.parentElement;
  while (node && node !== document.body) {
    const { overflowY } = window.getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') return node;
    node = node.parentElement;
  }
  return null;
}

function getScrollBehavior() {
  if (!window.matchMedia) return 'smooth';
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

function scrollInputToTopOfScrollContainer(input, offsetPx = 16) {
  const behavior = getScrollBehavior();
  const container = findScrollContainer(input);
  if (!container) {
    input.scrollIntoView?.({ block: 'start', behavior });
    return;
  }
  const containerRect = container.getBoundingClientRect();
  const inputRect = input.getBoundingClientRect();
  const targetScrollTop = container.scrollTop + inputRect.top - containerRect.top - offsetPx;
  container.scrollTo({ top: Math.max(0, targetScrollTop), behavior });
}

function isKeyboardField(target) {
  return target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement;
}
```

## React state & refs

```javascript
const [keyboardFieldFocused, setKeyboardFieldFocused] = useState(false);
const [keyboardClearancePx, setKeyboardClearancePx] = useState(0);
const keyboardFocusedInputRef = useRef(null);
const slideHeadingRef = useRef(null);
const slideEnteredAtRef = useRef(0);
const slideUserIntentRef = useRef(false);
```

Mark which steps need keyboard treatment (e.g. `KEYBOARD_SLIDE_INDICES = [1, 2]`).

## Event handlers (wrap step content)

```javascript
const onPointerDown = (e) => {
  if (isKeyboardField(e.target)) slideUserIntentRef.current = true;
};

const onFocusIn = (e) => {
  const target = e.target;
  if (!isKeyboardField(target)) return;

  const recentlyEntered = Date.now() - slideEnteredAtRef.current < KEYBOARD_SLIDE_ENTRY_FOCUS_GUARD_MS;
  if (recentlyEntered && !slideUserIntentRef.current) {
    target.blur();
    slideHeadingRef.current?.focus({ preventScroll: true });
    return;
  }

  slideUserIntentRef.current = false;
  setKeyboardFieldFocused(true);
  const measured = measureKeyboardClearance();
  setKeyboardClearancePx(measured > 0 ? measured : FALLBACK_KEYBOARD_CLEARANCE_PX);
  keyboardFocusedInputRef.current = target;
};

const onFocusOut = (e) => {
  if (e.currentTarget.contains(e.relatedTarget)) return; // moving between fields in same wrapper
  setKeyboardFieldFocused(false);
  setKeyboardClearancePx(0);
  keyboardFocusedInputRef.current = null;
};
```

Non-text controls (toggles, switches) inside the wrapper **must not** trigger clearance — guard with `isKeyboardField`.

## Effects

**On step entry (`useLayoutEffect` when entering a keyboard step):**

- Record `slideEnteredAtRef`, clear intent/focus state.
- `document.activeElement?.blur()`.
- Focus step heading: `tabIndex={-1}` + `slideHeadingRef.current?.focus({ preventScroll: true })`.

**Scroll after focus (`useEffect` on `keyboardFieldFocused`, `keyboardClearancePx`):**

- Double `requestAnimationFrame` then call `scrollInputToTopOfScrollContainer(ref.current)`.

**Sync clearance height (`useEffect` while focused):**

- Listen to `visualViewport` `resize` / `scroll`.
- On native: `@capacitor/keyboard` `keyboardWillShow` / `keyboardDidShow` → `setKeyboardClearancePx(info.keyboardHeight)`.

**Leaving keyboard steps:** reset focus, clearance, refs.

## JSX: spacer + transitions

Place **below** the card/form, inside the mobile form only:

```jsx
{isKeyboardSlide(slideIndex) ? (
  <div
    aria-hidden
    data-testid="keyboard-spacer"
    className={[
      'shrink-0',
      keyboardFieldFocused ? 'transition-[height] duration-300 ease-smooth' : '',
    ].join(' ')}
    style={{ height: keyboardFieldFocused ? keyboardClearancePx : 0 }}
  />
) : null}
```

- **Expand:** transition class when focused.
- **Collapse:** remove transition class so height snaps to `0` instantly.

Use project Tailwind tokens (`ease-smooth`, etc.) — no arbitrary colors.

## Multi-step / wizard gotchas

| Issue | Fix |
|-------|-----|
| Next → Finish **click-through** submits empty form | Primary action `type="button"` + explicit handler; form `onSubmit={(e) => e.preventDefault()}`; disable action ~300ms after step change |
| Auto-focus on step entry | Entry guard + blur + focus heading in `useLayoutEffect` |
| Native “Fill out this field” tooltip | `noValidate` on form; validate in JS (toast), not `required` |
| `scrollIntoView` missing in jsdom | Optional chaining: `input.scrollIntoView?.(...)` |

## Testing (required for behavior changes)

Cover in client tests (`within` mobile form group):

- Entering keyboard step: **no focus**, spacer height `0`, no validation toast.
- Tap field: spacer → fallback height (e.g. `320px`).
- Blur: spacer snaps to `0`.
- Unit test `scrollInputToTopOfScrollContainer` with mocked `scrollTo` / `getBoundingClientRect`.
- Finish/submit tests: `waitFor` button **enabled** after finish guard if applicable.

## When NOT to use

- Desktop layouts (`md+`) — keep single-page form unchanged.
- When app already uses **`KeyboardResize.Native`** and shrinking layout is acceptable.
- Global `scroll-behavior: smooth` on `<main>` — prefer explicit `scrollTo` per focus.

## Docked composer helpers

```javascript
function composerBottom(form, keyboardHeight = 0) {
  const viewport = typeof window !== 'undefined' ? window.visualViewport : null;
  const visibleBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
  const covered = Math.max(0, window.innerHeight - visibleBottom);
  const lift = Math.max(covered, Number(keyboardHeight) || 0);
  const limit = window.innerHeight - lift;
  const parent = form?.offsetParent;
  const rect = parent?.getBoundingClientRect?.();
  const parentBottom = rect && rect.height > 0 ? rect.bottom : window.innerHeight;
  return Math.max(0, parentBottom - limit);
}
```

Wire focus with `useKeyboardInputClearance({ scrollFocusedField: false })`, delay dock until the keyboard is up, then apply `fixed` + `composerBottom` and list padding. Tests: tap field → composer gains `fixed` and a non-zero `bottom`; blur → clears.

## Reference implementation

- Sortable **`CreateListForm`** — spacer + scroll (slides 2–3). See [sortable-reference.md](sortable-reference.md).
- The Daily Score **`GroupParlor`** and **`ScoreFeed` CommentList** — docked composer above the keyboard.
- Shared wrappers when present: `KeyboardClearance` / `useKeyboardInputClearance` / `keyboardInputClearance.js`.
