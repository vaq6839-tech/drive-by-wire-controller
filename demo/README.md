# Interactive 3D demo

- **Quickest:** open `drive-by-wire-demo-offline.html` in Chrome or Edge. It is one file and needs no internet.
- **Editable version:** `index.html` plus `js/`. Serve the folder (`python3 -m http.server`) and open it in a browser.
- After editing, rebuild the offline file: `npm i three@0.169.0 esbuild && node build-offline.mjs`

| Key | Action |
|---|---|
| W, S | Gas, brake |
| A, D | Steer |
| Space | RB: controller takes or gives back control |
| E, F | E-stop, freeze the ESP32 |
| 1, 2, 3 | Board, in the car, drive |
| X, R, M, B | See-through, restart, sound, blow apart |

The board, parts and copper come from `hardware/rev1`. The control rules copy `ControllerReaderPCB`. The car's motion is a simple model, not a measurement of the real car.
Component models: KiCad libraries (CC-BY-SA 4.0 with the KiCad library exception).
