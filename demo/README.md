# Interactive 3D demo

- **To present:** open `drive-by-wire-demo-offline.html` in Chrome or Edge on a PC with a graphics card. It is one file and needs no internet.
- **To edit:** `index.html` plus `js/`. Serve the folder (`python3 -m http.server`) and open it in a browser.
- After editing, rebuild the offline file: `npm i three@0.169.0 esbuild && node build-offline.mjs`

| Key | Action |
|---|---|
| T | Presenter mode: Right or Page Down for the next step, Left or Page Up to go back, Esc to end. Slide clickers work |
| V | Serial monitor: what the firmware prints, plus a graph of the voltages it reports |
| K | Run the same freeze twice, without and with the watchdog |
| P, L | Play the film, loop it (any other key stops it) |
| W, S | Gas, brake |
| A, D | Steer |
| Space | RB: controller takes or gives back control |
| E, F | E-stop, freeze the ESP32 |
| 1, 2, 3 | Board, in the car, drive |
| C, X, R | Camera, see-through, restart |
| B, M, H | Blow apart, sound, hide the interface |

The interface is frosted glass drawn by `js/hud.js`: it blurs and bends the live scene, and every panel moves on springs. The words and buttons on top are HTML in `index.html`. The controller is `js/pad.js`: its outline is turned into a distance map so the same glass shader can draw it. The view switch, menu and slider fade out when the mouse is still. Sound, quality, camera and film loop are in the menu at top left.

Board and In the car take place in a studio, Drive on the sunset track; both are in `js/world.js`. Changing place melts from one to the other (`melt` in `js/post.js`). The car body turning to glass is in `js/car.js`.

**Presenter mode:** the words, scenes and order are in `js/talk.js`. Edit them there, then rebuild the offline file. Click any part of the board to glide in on it; click it again, or press Esc, to glide back.

The serial monitor (`js/serial.js`) is read only. Its lines and timing come from the `Serial` calls in `ControllerReaderPCB.ino`; if you change those, change `print` and `plot` in `js/sim.js` to match.

The board, parts and copper come from `hardware/rev1`. The control rules copy `ControllerReaderPCB`. The car and its motion are illustrations, not the real test car.

## Credits

- Car: "Car Concept" by Eric Chadwick (Khronos glTF Sample Assets), from a public-domain model by Unity Fan. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed: logos removed, repainted, simplified.
- Sky (belfast_sunset_puresky), trees, asphalt, grass and barriers: [Poly Haven](https://polyhaven.com), CC0.
- Circuit part models: KiCad libraries, CC BY-SA 4.0 with the KiCad library exception.
- Sound: synthesised live in `js/sound.js`, no recordings.
- Type: Inter, Inter Tight and JetBrains Mono, SIL Open Font License 1.1.
