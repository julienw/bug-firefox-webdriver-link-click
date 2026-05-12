# Firefox WebDriver bug: inline `<a>` in shadow DOM not clickable at fractional y-coordinate

## How to run

```
npm install
npm test
```

Test output (stdout):

```
>>>> FAIL case-inline  display=inline  rects=[0x0@(33.0,32.5),32x32@(33.0,32.5),0x0@(33.0,64.5)]
>>>>      Element <a id="inner" href="#"> could not be scrolled into view
>>>> OK   case-block  display=block  rects=[32x32@(65.0,32.5)]
```

Geckodriver trace logs are printed to stderr. To suppress them:

```
npm test 2>/dev/null
```

Tested with Firefox 140.10.0esr and geckodriver 0.36.0.

## What it tests

Two custom elements with an `<a>` in their shadow DOM. Both sit inside a flex container with a 33px-tall sibling, which places the 32px button at a fractional y-coordinate (y=N.5, because (33-32)/2 = 0.5px offset). The only difference between the two elements is the CSS `display` of the inner `<a>`:

- `case-inline`: `<a display:inline>` wrapping a flex `<span>` — **fails to click**
- `case-block`: `<a display:block>` wrapping a flex `<span>` — clicks fine

## Root cause

`getPointerInteractablePaintTree` in `remote/shared/DOM.sys.mjs` uses `getClientRects()[0]` to find the element's in-view centre point. For an inline `<a>` wrapping a block/flex child, `getClientRects()` returns three entries: two zero-size line-boxes (before and after the block child) and the actual content rect in the middle. `rects[0]` is therefore the zero-size line-box.

`getInViewCentrePoint` then applies `Math.floor` to compute the centre. When the element is at a fractional y (e.g. y=32.5):

```
centre = { x: floor(33.0), y: floor(32.5) } = { x: 33, y: 32 }
```

y=32 is **below** the element's actual start at y=32.5, so `shadowRoot.elementsFromPoint(33, 32)` returns an empty array. `isInView` returns false and Marionette throws `ElementNotInteractableError: could not be scrolled into view`.

With `display:block`, `rects[0]` is the full 32×32 rect, so the centre is computed as `(33+16, 32.5+16) ≈ (49, 48)` — inside the element — and the click succeeds.

## Fix

`getPointerInteractablePaintTree` should find the **first non-zero rect** from `getClientRects()` rather than always using index 0.
