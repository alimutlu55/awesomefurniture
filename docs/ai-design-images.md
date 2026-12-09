# AI design images

The sparkle **AI image** button in the top toolbar captures the whole current design as three
1024 × 768 (1K) JPEGs at 97% quality: front, left perspective and right perspective. The captures use the
existing material colors and texture maps with a neutral, unlit capture pass, close the cabinet doors, include furniture hidden by editor
selection, and omit selection glows, dimensions and handles. A separate scene and offscreen
render target keep the editor camera and viewport unchanged.
All three cameras fit the complete visible furniture geometry, including elevated upper units,
shared worktops and rotated return wings, with an 8% margin at every image edge. A level camera
at 135 cm and a 45° vertical field of view (approximately a 32 mm architectural lens at 4:3)
keep verticals parallel. Supporting cameras turn 20° to either side of the overview and retain
the same whole-design target instead of zooming into individual wings.

Reference captures have no directional lighting, environment reflections, shadow maps, painted
contact shadows or ambient-occlusion overlays. Unlit materials preserve diffuse textures,
configured colors, transparency and glass outlines. Editor-only darkening of cabinet backs and
plinths is removed for the reference pass. Thin geometry contours keep actual panel divisions
legible where adjoining faces share the same color, without shading the surfaces. Tone mapping is disabled during capture; the editor's
materials, lighting, shadow settings and exposure are restored before returning to the viewport.

The same synchronous snapshot supplies a versioned JSON specification with room walls,
openings, ceilings, furniture positions/rotations, dimensions, sections, resolved fitting and
divider positions, custom roof profiles, door details, finish colors and the full installation
technical drawing set (including construction, cutting/hardware lists and review issues).
Design lengths are centimetres; technical drawing lengths are millimetres. Camera metadata stays within the app’s request and is not forwarded to Gemini. No saved project/session identifiers are required.

`POST /api/design-images` accepts `{ specification, references, renderConfig? }` and returns
`{ model, image: { mimeType, data }, text? }`. The server validates three distinct views, limits the
request to 12 MiB and specification to 2 MiB, and uses Gemini's Interactions REST API with
`gemini-nano-banana-2.1`, `store: false`, `generation_config.thinking_level: high`, and a text-plus-image response (`response_format: [{ type: "text" }, { type: "image", mime_type: "image/jpeg", image_size: "2K", aspect_ratio: "4:3" }]`). The output aspect ratio matches the reference captures to avoid cropping or expanding the room. One 2K photograph is generated
from all three references. Final model text is shown beneath the photograph when returned; thought steps are excluded. Image-only responses remain usable, while responses without an image still report a generation error.

Gemini receives the three reference images, numbered plain-language view roles, dynamic system
instructions and a concise Tier 1 manifest of selected finishes and per-wing modules.
`serializeConfigurationSummary` extracts only active finishes, fitting overrides, accessories, bays,
item sizes/positions, divider layouts and selected wall finishes from the validated specification.
Per piece it names every board decor (carcass, fronts, drawers, back panels, worktop, backsplash and any
door leaf with its own decor), the front style with its overlay and reveal (`front-styles.ts`), and the
handle's kind, size and finish (`handles.ts`); a handle-rail front says it has no handles, whatever handle
is saved. Room fixtures and furnishings follow with their type, size, place and finishes. Every name comes
from a registry (`decor-prompt-manifest.ts`, `room-items-summary.ts`); the contract accepts only registry
values for them, so they carry no text a client wrote (piece names and wall ids still do, as before).
Unselected palette entries, full design JSON, technical drawings, and camera metadata are never forwarded to Gemini. The app retains its versioned specification for validation,
preview and download. The compact JSON preview omits drawing vectors and deduplicates review
issues using `src/application/projects/design-image-model-specification.ts`.
The server always orders the images as front, left and right, even if the request arrives in a
different order. The three numbered labels identify front, left and right overviews of the same
design. Image 1 locks the camera and configured joinery geometry; Images 2 and 3 verify internal
module divisions and occluded geometry without changing the camera or duplicating furniture.
Tier 2 explicitly removes floor-base strips and completes cropped walls, ceiling and flooring.

Clicking the toolbar **AI image** button opens an Apple-inspired presentation sheet with design highlights
and an explicit "Generate Image" option, rather than immediately initiating a paid generation.
During generation, users enjoy a magical waiting experience with animated aurora lighting, a celestial
luminous orb, twinkling particles, dynamic photography staging messages, and a glass cancellation control.
Opening the dialog immediately prepares the three 1K reference images and shows them with full-size links. An expandable JSON preview and download show the compact design specification, explicitly marked as not sent to Gemini. Generate reuses the reviewed snapshot; reopening the dialog refreshes it from the current design.
When complete, the generated photograph is revealed with one-tap image saving and the option to generate again.
The app keeps the result only in the mounted editor's memory; download it before leaving the design.
Generated images are visualizations and may differ from precise construction geometry.

Each look in the Generate image dialog has its own prompt, chosen by `renderConfig.style`
(`RENDER_STYLES` in `src/application/projects/design-image.ts`; omitted means `realistic`).
`STYLE_PROMPTS` in `src/infrastructure/gemini/design-image-styles.ts` holds, per look, the front
reference label, the system instruction and the text that opens and closes the final block. The
left/right labels, the Tier 1 manifest (`serializeConfigurationSummary`), the board swatches, the
model, `thinking_level: high` and the 2K 4:3 JPEG output are shared, so every look keeps the
same geometry and finish locks.

| Look | File | Direction |
|---|---|---|
| Realistic photo | `design-image-prompt.ts` | Lived-in editorial interior photograph: Architectural Digest standard, Phase One IQ4 with a 28–35 mm tilt-shift lens, completed plaster and oak room, off-camera daylight, staging level 1–3. |
| Studio look | `studio-image-prompt.ts` | High-key catalogue product photograph: the joinery alone in a minimal warm-white set with a pale floor, large softbox key at 5000K for true-to-swatch colour, deep depth of field, tonal contents, an empty floor. |
| Concept render | `concept-image-prompt.ts` | Architect's presentation illustration: ruled ink linework with a weight hierarchy over light watercolour washes in the finishes' true hues, the room fading into white paper, no text or annotations. |

All three instructions follow the same structure (camera and perspective, Tier 1 locked
geometry and finishes, Tier 2 completion of the unfinished capture, Tier 3 forbidden inventions,
styling, lighting). Following Google's guidance for Gemini image models, they name the medium
first, describe the scene as prose, state what must stay unchanged, and say what the image is
(and is not: the studio set has no props on the floor, the concept is "not a photograph or a CGI
render").

`renderConfig` carries category, style, staging level (1, 2 or 3), `hasIntegratedLed` and
`hasCeilingBulkhead`; its category must match the configured furniture. Without it, category
follows the furniture product (kitchen if any kitchen unit exists, otherwise wardrobe), the look
is realistic, staging is Level 2, and both flags are false. The staging level shapes only the
realistic photograph; the studio and concept looks set their own restrained styling. The editor
sends the chosen look with staging Level 2 and has no staging, LED or bulkhead controls. Only the
active look, category, staging and lighting/ceiling rules reach Gemini; rug styling appears only
in a realistic Level 3 photograph. Shadow-free reference captures communicate finishes; each look
adds its own light and shading.

While generation runs, an animated sparkle and light trails show the waiting state; the reference preview returns after generation. The two progress labels reflect capture and the pending image request;
the animation does not estimate a completion percentage. Decorative captions rotate, with
a longer-wait message after a minute. Reduced-motion preferences disable all loader motion.
Success, errors, cancellation, and editor disposal stop the animation and its timers.

## Configure the key

For `npm run dev` and `npm run preview`, set `GEMINI_API_KEY` and `LOG_LEVEL` in the shell
environment or ignored `.env.local` file, then restart Vite. `LOG_LEVEL=debug` enables both full
Gemini request logging and the “What we’ll send to Gemini” review section. Use `info` or unset
the value to disable both. Vite embeds the level in the frontend bundle at build time, so changing
it requires restarting the dev server or rebuilding. The level itself is safe to expose in the
bundle; never put secrets in it. There is no client-side key setting.
Never use `VITE_GEMINI_API_KEY`: Vite exposes `VITE_` variables to browsers.

For Cloudflare, set the runtime secret separately on production and development:

```sh
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put GEMINI_API_KEY --env dev
```

These commands prompt for the key; do not put it in the command line or wrangler.jsonc.
Build-time environment variables on Workers Builds do not substitute for runtime secrets.
For Wrangler local development, copy `.dev.vars.example` to `.dev.vars` and set `LOG_LEVEL`
there; also build the frontend with `LOG_LEVEL=debug` to show the review section. In Cloudflare,
set the build environment and Worker variable `LOG_LEVEL` to `debug` for the environment where
debugging is needed, then set both back to `info` or remove them to disable debug output. Both
local variable files are ignored by git. Use a Gemini project with image-generation
access and billing enabled. A missing key produces a 503 with the operator code `NOT_CONFIGURED`.
Customers see only “Image generation is temporarily unavailable. Please try again later.”
The browser maps known error codes to customer copy and never displays server/provider message text,
including messages about credentials, billing or configuration. Unexpected browser errors use the same safe fallback.

Cloudflare serves static assets as before and routes `/api/*` to `src/app/worker.ts`.
The API rejects cross-origin browser requests and uses a Cloudflare rate-limit binding
allowing three generations per minute per IP/location. Vite uses a shared three-per-minute
local limit. Each generation is paid with credits ([credits](credits.md)): the request carries the
visitor's Supabase access token and an `Idempotency-Key`, 4 credits are reserved before Gemini is
called and kept only when an image is returned; any failure, timeout or cancellation refunds them.
Too few credits answer 402 `INSUFFICIENT_CREDITS` with `cost` and `balance`, and the editor opens the
wallet. Without a configured ledger the endpoint answers 503 and Gemini is not called. The response
adds `credits: { balance, cost }`. Keep provider quotas/budget controls as a second limit. Cancellation
aborts the request, but a generation already accepted by Google may still incur charges. Requests
have a 150-second upstream timeout and are never automatically retried.

Errors use `{ error: { code, message } }` with 400 (invalid design/JSON), 403 (origin),
405 (method), 413 (size), 415 (content type), 429 (limit/quota), 502 (provider/no image),
503 (configuration), and 504 (timeout). All API responses use `Cache-Control: no-store`.
By default, full Gemini request logging is off. Set the server-side `LOG_LEVEL=debug` to log the
complete serialized request body under the `gemini_image_request` event, including prompts, design
summary, and base64 reference images. The API key is in a separate header and is not logged. These
logs contain user design data; restrict log access and retention accordingly. Any other log level,
including an unset value, disables this payload log. Provider response bodies and credentials are
never returned to the browser.
Server failure logs contain only an event name, generated request ID, model, application error code,
upstream HTTP status, Google's canonical error status (`providerReason`, e.g. `INVALID_ARGUMENT`) and
Google's error message (`providerMessage`) with key-like and long base64-like runs redacted and capped
at 300 characters; the request ID is also returned in `X-Request-ID` for operator correlation.
The Interactions `ImageResponseFormat` supports JPEG output. PNG is accepted for reference inputs,
but must not be requested as the output MIME type; the viewer downloads the actual returned format.
Do not set `response_format.delivery`: although listed in the schema, Nano Banana 2.1 rejects it
with 400 "Image delivery mode is not supported." and returns inline image data by default.

API references: [Nano Banana 2.1](https://ai.google.dev/gemini-api/docs/models/gemini-nano-banana-2.1),
[image generation](https://ai.google.dev/gemini-api/docs/image-generation), and
[Interactions API](https://ai.google.dev/api/interactions-api).

## Verification

`npm run check` includes request validation, outbound Gemini contract, safe provider errors,
rate limits, geometry cleanup, specification fidelity and static-asset routing tests.
With Vite running on port 5177, run `npm run check:ai-images` for real WebGL captures
of a shaped wardrobe and an L-shaped kitchen, desktop/mobile loading layouts, reduced motion,
download, retry, cancellation, and disposal checks. The script holds the mocked response while
verifying the loading state, then writes review images
and JSON to `/tmp/wardrobe-ai-verification` (override with `AI_IMAGE_OUTPUT`). It makes no
paid Gemini calls. A live smoke test requires the configured runtime key.
