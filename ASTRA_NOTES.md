# Canine Head Atlas · graphics and title screen

## What changed

- The existing PMREM studio and ACES tone mapping now use a warmer directional key, cooler rim, softer fill and explicit sRGB output. The slate backdrop and feathered bench shadow separate the specimen from the panels. Light mode is still available.
- Bone has warm grazing light, more varied roughness and baked cavity shading. Gold nerves stand apart from ivory bone. Arteries and veins have softer highlights, muscle fibers follow the existing texture coordinates, and glands retain their modeled lobules.
- Hover and selection add light at grazing angles. Label chips land on whole pixels and the leader lines have a contrasting underlay. The reset camera leaves more room around the muzzle and back of the head.
- The title uses the actual CT meshes with a separate camera and lighting. Use arrows and Enter, tap a menu item, or press Escape to explore. Choosing a mode during loading queues it. Credits opens the README sources. Returning through **Title screen → Quiz** keeps the current score. Explore leaves quiz mode. Existing study and test URLs such as `?v=left&layers=bone` bypass the menu.
- The title shares the atlas renderer. Its turntable runs at most 30 frames per second, stops with reduced motion, and has no active frame callback after entry. The atlas reuses the key shadow map during camera moves and retains adaptive shadow resolution. Phone panels now use the full available width, with the quiz strip below the wrapped controls.

## Screenshot comparison

Headless Google Chrome with SwiftShader, served by Python on localhost. Desktop captures are 1400 × 900. After the command-line checks, I used Chrome through Playwright to hold the viewport constant and wait for the WebGL canvas and labels to settle. The baseline uses the files from `92f47e5` and waits for its background lighting calculation.

| View | Before | After |
| --- | --- | --- |
| Default layers | [Original](docs/astra/before-default.png) | [Updated](docs/astra/after-default.png) |
| Left lateral, bone only | [Original](docs/astra/before-bone.png) | [Updated](docs/astra/after-bone.png) |
| Left lateral, bone and both neurovascular layers, labels off | [Original](docs/astra/before-vessels.png) | [Updated](docs/astra/after-vessels.png) |
| Title | — | [Desktop](docs/astra/title.png) · [412 × 915 touch viewport](docs/astra/title-phone.png) |

In the matched neurovascular images, I sampled the yellow nerve across the muzzle and the bone directly below it (x 609–617, y 477–478 and 481–482, inclusive). The Euclidean distance between their mean 8-bit RGB values rose from 42 to 85. This is a local color comparison only.

## Checks and limitations

- Checked keyboard entry, credits, touch entry, quiz reveal and score retention, individual layers, mandible isolation, whole, bisected, tray and floor views, search and fly-to, fullscreen and the mobile layers sheet. SwiftShader and touch emulation do not establish real-device frame rates. At phone scale, adjacent quiz pins can still overlap when zoomed out.
- No changes to the anatomical assets, term list, anchors, layer assignments, tube radii or structure geometry. No new anatomical interpretations. The soft tissues remain schematic. Some paths disappear behind other surfaces or end abruptly, as in the source. The fiber texture illustrates direction without asserting individual fascicle anatomy.
- The warm edge light approximates scattering. The bench shadow is a soft gradient. The 343,118-byte `assets/cavity.bin` stores two lighting values per vertex for the whole skull and default Floor cut. It does not recompute contacts for every cut height or mandible position. A missing file or mismatched skull checksum leaves ordinary studio lighting intact.
- `js/bake.js` is an optional maintenance helper, never imported during normal use. To regenerate after a future CT replacement, call `(await import('./js/bake.js')).bake(window.__atlas.stage)` after loading the whole skull at default cut height. Save the returned Uint8Array as `assets/cavity.bin` and update the FNV-1a checksum in `loadSkull`. No build step is needed to serve the site.

## Muscles of mastication

Each side has its own closed masseter and temporalis. The offline generator (`../tools/mastication.py`, outside this repo) shrink-wraps the deep faces to depth maps sampled from the CT. The masseter spans the underside and medial edge of the zygomatic arch to the masseteric fossa, ventral ramus and angle. The temporalis fills the fossa toward the sagittal and nuchal crests and narrows medial to the arch onto the coronoid. The two records in `structures.json` contain the indexed meshes, fiber coordinates and tendon shading.

Matched 1440 × 900 Chrome captures on the RTX 4070 Laptop GPU, with Bone and superficial muscles on and labels off. Mandible controls affect bone only.

| View | Before (63a7780) | After |
| --- | --- | --- |
| Left lateral | [Before](docs/astra/mastication/before-left.jpg) | [After](docs/astra/mastication/after-left.jpg) |
| Dorsal | [Before](docs/astra/mastication/before-dorsal.jpg) | [After](docs/astra/mastication/after-dorsal.jpg) |
| Mandible off | [Before](docs/astra/mastication/before-off.jpg) | [After](docs/astra/mastication/after-off.jpg) |

Belly contours and tendon extent are estimates from bone landmarks. One masseter envelope represents all three strata, with fiber inclination varying by depth. Some of the unchanged parotid duct and auricular muscles pass beneath the new surfaces. A 0.32 mm voxel check found sampled bone surfaces up to about 1.5 mm inside the bellies.

Both original pins remain clickable but lie inside the volumes. Suggested left surface positions in atlas units are `masseter-m [-0.2600, -0.2200, -0.5231]` and `temporalis-m [-0.3597, 0.2708, -0.4509]`. No anchors changed.

## Tissue realism

Open **Layers → Quality** to switch between High and Standard. High adds transmission, thickness and color attenuation to cartilage and vessels. Standard skips the extra render pass and retains the surface detail. Standard is the default for coarse pointers and screens up to 760 CSS pixels wide. The browser remembers the setting.

Matched 1440 × 900 Chrome screenshots with labels off, taken on the NVIDIA GeForce RTX 4070 Laptop GPU using ANGLE OpenGL. The baseline is `8606a75`. The updated views use High. Both sets use the same studio lights, bone material and cameras.

| View | Before | After |
| --- | --- | --- |
| Left lateral, bone and superficial muscles | [Before](docs/astra/tissue/before-left.jpg) | [After](docs/astra/tissue/after-left.jpg) |
| Masseter and temporalis | [Before](docs/astra/tissue/before-jaw.jpg) | [After](docs/astra/tissue/after-jaw.jpg) |
| Bone, nerves and vessels at both depths | [Before](docs/astra/tissue/before-vessels.jpg) | [After](docs/astra/tissue/after-vessels.jpg) |
| Planum nasale and lips | [Before](docs/astra/tissue/before-nose.jpg) | [After](docs/astra/tissue/after-nose.jpg) |

`js/tissue.js` generates two shared textures locally. The 512² tile follows the existing fiber coordinates on muscles, nerves and vessels. Its transverse slope breaks up reflections on the thin muscle clearcoat. The 256² tile uses irregular cells projected from three axes for gland lobules, nose leather and finer skin detail. The pinna, anthelix, tragus and antitragus now show exposed cartilage. The cutaneous sac retains its skin material.

The silver attachment fades use the existing tendon weights plus estimated fades at the opposite ends of the two chewing muscles and the ends of muscle sheets. Warm grazing light approximates scattering. Vein folds affect shading only. The underlying paths, abrupt ends, intersections, attachment geometry and study pins are unchanged.

Checked layer switching, mandible controls, whole and cut views, search, hover, selection and quiz pins. Also tested both quality settings with all layers on in a 412 × 915 touch viewport on the RTX. This does not measure phone GPU performance.

## Title transition

Explore and Quiz share a 1.14 s camera move and reveal. First entry lands on Left lateral. Returning through **Title screen** reverses the move and preserves the study view. The renderer prepares shadows, labels and a still of the atlas before moving the live CT skull into the same framing and light. Any key or click finishes the transition. Reduced motion cuts immediately, and study URLs still bypass the menu.

Checked in Chrome on the RTX 4070 Laptop GPU with ANGLE OpenGL. At 1440 × 900 the longest measured animation-frame interval was 16.8 ms across Explore, return and Quiz. Also checked Quiz at 412 × 915 on the same GPU.
