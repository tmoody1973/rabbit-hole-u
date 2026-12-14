# Meshy prompt guide

Copied from the design doc so it can be opened on its own. Concept images already approved are in `assets/concepts/`.

Every asset uses the same prompt frame and the same style words, because Meshy's own guidance is that the first words carry the most weight and that a set stays consistent only when the style keywords never change ([prompting guide](https://docs.meshy.ai/en/webapp/guides/prompting), [text-to-3D tutorial](https://www.meshy.ai/tutorials/text-to-3d-model-tutorial)).

### Rules taken from Meshy's guidance

- **Order:** subject, then material, then art style, then technical constraints.
- **One object per prompt.** Scene descriptions fail; a building with its lawn, trees and people is three prompts.
- **Three to five descriptors.** Long lists of fine detail cause the model to drop parts of the prompt.
- **No separate negative field.** Exclusions go in the prompt as "no" or "without" phrases ([help article](https://help.meshy.ai/en/articles/9992028-how-to-use-negative-prompt-for-text-to-3d-i-can-t-find-any-text-input-to-enter-one)).
- **Describe shape language for stylized work:** round forms, exaggerated proportions.
- **Game assets:** add "game-ready", "clean edges" and "minimal geometry".
- **Limit:** 800 characters per prompt ([API reference](https://docs.meshy.ai/en/api/text-to-3d)).
- **No lettering.** Signs, clock numerals and book titles are left blank and added in code.

### The shared style suffix

Append this, unchanged, to every building and prop prompt:

```
stylized toy diorama style, chunky rounded shapes, exaggerated proportions, thick walls,
oversized roof, smooth matte clay-like surfaces, flat bright colors, low-poly, game-ready
asset, clean edges, minimal geometry, single isolated object, no text, no labels,
no people, no ground, no background
```

Shared texture prompt, where a texture prompt is used:

```
flat matte hand-painted colors, soft and clean, no gradients, no dirt, no weathering, no text
```

### Route A (preferred): image to 3D

Image input holds a set together better than text alone. Make one reference image per asset with the image model, all from the same frame, then send each to Meshy's image-to-3D.

Reference image frame:

```
A single [ASSET DESCRIPTION], three-quarter view from slightly above, centered,
plain white background, soft even lighting, no cast shadow, [SHARED STYLE SUFFIX]
```

Generate the library first and treat it as the style anchor: pass it as a reference image when generating the others so walls, roofs and color weight match.

| Image-to-3D setting | Value | Why |
| --- | --- | --- |
| `ai_model` | `latest` (Meshy 7.5) | Required for the low-poly option |
| `add_low_poly` | `true`, with `low_poly_detail` `high` for buildings and `low` for props | Returns a light mesh alongside the full one |
| `should_texture` | `true` | Textured GLB in one pass |
| `texture_resolution` | `2k` | Enough for a high camera; compressed to 1K later |
| `enable_pbr` | `false` | The look is flat and matte; fewer maps to download |
| `remove_lighting` | `true` | Keeps baked highlights out of the base color so scene lighting matches |
| `image_enhancement` | `true` | Default; switch to `false` only if it changes the style |
| `target_formats` | `["glb"]` | Only format the app loads |
| `origin_at` | `bottom` | Buildings sit on the ground without offsets |

Settings and names are from the [image-to-3D reference](https://docs.meshy.ai/en/api/image-to-3d).

### Route B: text to 3D prompts

Use these directly for text to 3D, or as the asset description inside the Route A image frame. Each ends with the shared style suffix.

| Asset | Prompt (before the suffix) |
| --- | --- |
| Workshop | A small red-brick architecture studio building with a dark slate sawtooth roof, one large cream-framed studio window, cream-white trim, a big round gear emblem on the front wall |
| Library | A small red-brick Georgian campus library with a dark slate roof, a white portico with four columns, a tall white central clock tower with a teal spire and a plain clock face with two hands and no numbers, cream-white trim |
| Lecture hall | A small red-brick Georgian lecture hall with a dark slate roof, a white colonnade of four columns across the front, a small white cupola with a purple dome, wide front steps |
| Radio station | A small red-brick college radio station building with a flat dark slate roof, a blank dark sign panel above a red-orange front door, two square windows, a small satellite dish on the roof |
| Radio tower | A tall thin radio antenna tower made of dark steel lattice, a red ball light at the top, a small concrete footing |
| Registrar | A small red-brick Georgian campus administration building with a dark slate hip roof, cream-white trim, a green front door, and a flagpole with a plain green pennant on the roof |
| Trophy case | A small red-brick campus gymnasium with a dark slate barrel-vaulted roof, cream-white trim, gold double doors, and one large gold trophy cup emblem above the entrance |
| Tree | A round stylized tree with one ball-shaped green canopy and a short brown trunk |
| Bench | A simple park bench with chunky wooden slats and rounded dark metal legs |
| Lamp post | A short campus lamp post with a round white globe on a dark green pole |
| Signpost | A wooden signpost with one blank rectangular sign board |
| Bike rack | A small metal bike rack with three rounded hoops |
| Hedge | A low rectangular hedge with rounded corners, bright green |
| Student | A small stylized African-American student character with dark brown skin, short curly black hair, a big round head, dot eyes, a plain hoodie and a backpack, standing in A-pose, single isolated character |

The building prompts describe types in the Howard-inspired layout (a Georgian red-brick library with a clock tower, a gym, an administration building). They name no real building, so the results are original designs. The stadium oval, the yard, the reservoir, the streets and the plain surrounding blocks are built in code, not generated.

For the student, set `pose_mode` to `a-pose`, then auto-rig and apply one walk animation. Make color variants by tinting in code, not by regenerating.

### The mascot

Tabs, Rabbit Hole U's mascot, is an original rabbit character: a chubby upright rabbit in a campus sweater with headphones around its neck, which ties the name to the radio station. It must not resemble any existing cartoon, film or brand rabbit; the bent ear, sweater and headphones are its own signature.

Text-to-3D prompt (also the asset description for the Route A image frame):

```
A chubby cartoon rabbit mascot standing upright on two legs, cream-white fur, long
upright ears with one ear bent at the tip, wearing a teal campus sweater with a plain
blank chest patch and large headphones resting around its neck, big round head, dot
eyes, short limbs, standing in A-pose, stylized toy mascot style, chunky rounded
shapes, exaggerated proportions, smooth matte clay-like surfaces, flat bright colors,
low-poly, game-ready asset, clean edges, single isolated character, no text, no
letters, no logo, no ground, no background
```

Voxel variant: keep the first three lines and replace everything from "stylized toy mascot style" with the voxel suffix above.

| Setting | Value |
| --- | --- |
| `pose_mode` | `a-pose`, so auto-rigging works |
| Low-poly target | About 4,000 triangles |
| Rigging | Auto-rig, then three animations: idle, walk, wave |
| Chest patch | Left blank; the "RHU" letters are added in code |

Where the mascot appears:

- Walks the campus paths on its own route, pausing at each building, and waves when the pointer comes near.
- Sits by the tower with headphones on while the station is on air.
- Hops in place during enrollment and other loading states.
- Stands on the transcript's share image and on the "nothing on file" page.

The mascot is also the guide. It leads the guided tour from building to building, and when a question is answered it walks to the building the answer came from while the camera follows. Clicking it gives one random fact from the year, generated from stored data.

The mascot's name is Tabs, after the forty open ones every rabbit hole leaves behind. Still to check: that the name is free to use for a mascot.

### If the campus goes voxel

Swap the shared suffix for this one and keep every subject line the same:

```
voxel art style, built from small cubes, blocky stepped edges, flat bright colors,
game-ready asset, single isolated object, no text, no labels, no people, no ground,
no background
```

### Accept or regenerate

Keep a model only if all of these hold. Otherwise regenerate with the same prompt before changing any words.

- [ ] Reads as the right building from a high three-quarter camera
- [ ] Wall thickness, roof overhang and color weight match the library
- [ ] No garbled lettering, no stray ground plane, no floating pieces
- [ ] One connected mesh, bottom flat at the origin
- [ ] Low-poly mesh is under about 8,000 triangles for a building and 1,500 for a prop
- [ ] Passes paprika3d's GLB audit after compression

Change one thing at a time when a prompt needs editing, and apply the same edit to every asset still to be generated.
