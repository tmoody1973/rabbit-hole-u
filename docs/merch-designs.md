# Merch design prompts

Five designs for the campus bookstore and the Printful Quick Store. Tarik generates these in ChatGPT; Claude Code does not. Finished files go in `assets/merch/` as transparent PNGs. The approved seal is `assets/concepts/seal.png`.

## Rules for every design

- Original artwork. Do not upload a real university's seal, sweatshirt or athletics logo as a reference image, and do not name one in the prompt. Describe the genre in words.
- Four colors or fewer, from the campus palette: teal #2F7F86, brick #B9583F, gold #E0A12B, ink #1F2A2E, cream #FBF7EF.
- Flat graphic only: no shirt, no model, no mockup. Printful adds the product.
- Check every word's spelling before upload.
- Export at the print size Printful lists for the product, on a transparent background.

## 1. The seal

Already made. One fix requested: the three shapes in the teal band should read as browser tabs.

```
Edit this seal: make the three gold shapes in the teal band look like browser tabs,
wider, with a slanted right edge and a small round dot on the left of each. Change
nothing else. Output on a transparent background.
```

## 2. Varsity crewneck

Done, in two colorways. Vector files: `assets/merch/crewneck-ink.svg` and `assets/merch/crewneck-teal.svg`. Print files (transparent PNG, 3600 x 3300, which is 12 x 11 in at 300 dpi): the matching `-3600x3300.png` files beside them. The prompt that produced the first draft:

```
Design an original collegiate sweatshirt graphic for a fictional school, as a flat
vector print file on a transparent background. No shirt, no model, no mockup.

Layout, top to bottom, centered:
1. The words "RABBIT HOLE" in large arched varsity block capitals, dark ink #1F2A2E
   with a thin gold #E0A12B outline.
2. A round seal in the middle, with a scalloped dark ink outer edge and a gold ring.
   Inside: a shield with a teal #2F7F86 top band holding three small browser-tab
   shapes, and below it the silhouette of a rabbit with one bent ear looking down a
   round burrow hole.
3. The word "UNIVERSITY" in straight varsity block capitals, same ink and gold outline.

Classic American college bookstore style. Thick clean shapes that print well on
fabric. Four colors only: ink, gold, teal, cream. Spell every word exactly as
written. Do not resemble any real university's seal or lettering.
```

A second colorway for dark shirts: add "Make a second version for a dark teal shirt: cream lettering with a gold outline."

## 3. Athletics mark: Tabs

First draft received: `assets/merch/tabs-athletics-draft.png` (raster, needs a larger or vector version before print). The prompt that produced it:

```
Design an original college athletics logo for a fictional team called the "Tabs".
Flat vector on a transparent background, no mockup.

The mascot: a bold, front-facing rabbit head with a determined, friendly expression,
one ear standing straight and one ear bent at the tip, wearing headphones around
the base of the ears. Thick outlines, sharp angular shading in two tones, in the
style of modern college sports logos.

Above the head: small spaced capitals "RABBIT HOLE" in brick red #B9583F, and below
that the word "TABS" in a heavy custom athletic typeface in dark ink #1F2A2E. Give
the letter T a small folded top-right corner, like a browser tab.

Colors: ink #1F2A2E, teal #2F7F86, brick #B9583F, cream #FBF7EF. Do not resemble
any real team's logo or mascot.
```

Also ask for: "Now give me the rabbit head alone, no text, for a cap." Caps are embroidered, so ask for three colors and no thin lines.

## 4. WRHU campus radio

First draft received: `assets/merch/wrhu-radio-draft.png` (raster, needs a larger or vector version before print). The prompt that produced it:

```
Design an original vintage college radio station t-shirt graphic, flat vector on a
transparent background, no mockup.

Center: a simple radio tower with three curved signal waves on each side. A small
rabbit silhouette with one bent ear sits at the base of the tower wearing headphones.
Above the tower: "WRHU" in large rounded bold capitals. Below: "CAMPUS RADIO" in
small spaced capitals, and under that "REQUESTS TAKEN, RABBIT HOLES ENCOURAGED".

Two colors only: brick red #B9583F and cream #FBF7EF, with a slightly worn 1970s
screen-print look. Spell every word exactly as written.
```

## 5. Department of One More Tab

First draft received: `assets/merch/one-more-tab-draft.png` (raster, needs a larger or vector version before print). The prompt that produced it:

```
Design an original college department t-shirt graphic, flat vector on a transparent
background, no mockup.

Three stacked lines, centered, in classic collegiate serif capitals, dark ink
#1F2A2E:
"RABBIT HOLE UNIVERSITY"
"DEPARTMENT OF"
"ONE MORE TAB"
The third line is the largest. Under it, a thin gold #E0A12B rule, then a row of
nine tiny browser-tab shapes in teal #2F7F86, the last one marked with a small "+".
Below that, small capitals: "EST. 2026".

Plain, dry and official-looking, like a real department shirt. Spell every word
exactly as written.
```

## Products

| Item | Design | In the 3D scene |
| --- | --- | --- |
| Crewneck | 2 | Tabs wears it (decal on sweater, cream or teal) |
| Hoodie | 2 | Tabs wears it (same decal, ink) |
| Tee | 3, 4 or 5 | Tabs wears it (decal, brick or cream) |
| Cap | 3, head only | Small prop on Tabs's head |
| Tote | 4 | Small prop in Tabs's hand |
| Mug | 1 | Shelf only |
| Sticker | 1 | Shelf only |
| Cuffed Beanie (Yupoong 1501KC, grey) | 3, head only, embroidered | Shelf only, photo only (no try-on) |

## After generating

1. Check spelling and colors. Ask ChatGPT for a transparent PNG at the largest size it offers.
2. Create a Printful account and a Quick Store (US only). Add each product, upload the design, set a price.
3. Download each product's mockup image from Printful and save it to `assets/merch/mockups/`.
4. Give Claude Code the Quick Store product links for the Buy buttons.
