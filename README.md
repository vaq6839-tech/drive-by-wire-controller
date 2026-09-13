# Drive-by-Wire Car Controller

Gamepad-controlled drive-by-wire retrofit: an ESP32-S3 emulates a vehicle's accelerator, brake, and steering sensor signals so the car can be driven from an Xbox controller.

<!-- TODO: paste your unlisted YouTube link here once uploaded -->
**Demo video:** _TODO — add link_

---

> ### ⚠️ Safety notice
>
> This firmware commands the throttle, brakes, and steering of a real vehicle. It has no
> redundancy beyond what is described under [Known limitations](#known-limitations), and it
> has not been through any functional-safety process (ISO 26262 or otherwise).
>
> It is published as an engineering portfolio piece and a reference for similar coursework.
> Do not operate it on public roads, and do not run it on a vehicle without a physical
> kill switch and a driver able to take over instantly.

---

## What it does

A car's ECU does not listen to the pedals directly — it reads *analog voltages* from the
pedal and steering sensors. This project intercepts those signals: six relays disconnect the
car's real sensors and substitute the outputs of two MCP4728 12-bit DACs, which the ESP32-S3
drives to reproduce the exact voltages the ECU expects. An Xbox controller connected over
Bluetooth then supplies throttle, braking, and steering, and the right bumper hands control
back to the physical pedals at any time.

The interesting part is not the gamepad — it is that the accelerator, brake, and steering
each use **two complementary sensor signals** that the ECU cross-checks against each other.
Emulating only one, or emulating both with the wrong relationship, makes the ECU fault out.
The calibration below reproduces both halves of each pair.

## How it works

```
Xbox controller ──Bluetooth──▶ ESP32-S3 ──┬── I²C bus 0 ──▶ MCP4728 ──▶ accelerator + brake signals
                                          │   (GPIO 8/9)     @ 0x60
                                          │
                                          ├── I²C bus 1 ──▶ MCP4728 ──▶ steering signals
                                          │   (GPIO 10/11)   @ 0x60
                                          │
                                          └── 6 relays ────▶ real sensors ⇄ DAC outputs
                                              (GPIO 37–42)
```

Both DACs ship with the same fixed I²C address (`0x60`), so they cannot share a bus. The
firmware runs a second `TwoWire` instance on a separate pin pair rather than requiring an
address-reprogrammed part.

### Controls

| Input | Action |
|---|---|
| Right trigger | Accelerator (0–1023 → mapped to both accelerator signals) |
| Left trigger | Brake (0–1023 → mapped to both brake signals) |
| D-pad left / right | Steer full left / full right (released → center) |
| Right bumper | Toggle **manual ⇄ autonomous** (edge-detected) |

### Signal map

**Bus 0 — pedals** (`SDA = GPIO 8`, `SCL = GPIO 9`)

| Channel | Signal | Idle | Full | Wire colour |
|---|---|---|---|---|
| A | Accelerator A | 372 (0.43 V) | 1746 (1.98 V) | Black |
| B | Accelerator B | 710 (0.79 V) | 3475 (3.90 V) | Orange |
| C | Brake A | 3112 (3.52 V) | 1860 (2.09 V) | White |
| D | Brake B | 1360 (1.53 V) | 2675 (3.00 V) | Purple |

Accelerator B tracks at roughly twice the voltage of A; the two brake signals move in
opposite directions. Both are standard redundant-sensor patterns.

**Bus 1 — steering** (`SDA = GPIO 10`, `SCL = GPIO 11`)

| Channel | Signal | Left | Center | Right | Wire colour |
|---|---|---|---|---|---|
| A | Steering A | 993 (1.11 V) | 2230 (2.50 V) | 3650 (4.10 V) | Blue |
| B | Steering B | 3539 (4.00 V) | 2273 (2.57 V) | 979 (1.11 V) | Gray |

The two steering signals mirror each other about the center point.

**Relays** — `GPIO 42, 41, 40, 39, 38, 37`, **active LOW**. All six are driven HIGH in
`setup()`, so the vehicle powers up in manual control.

<!-- TODO: document what each of the six relays switches -->
_TODO: identify which sensor line each individual relay interrupts._

### Failsafe

If the controller disconnects, `onDisconnectedController()` immediately returns every DAC
channel to its idle value, forces all six relays HIGH, and clears `autonomousMode` — handing
the car back to its own pedals without waiting for the main loop.

## Hardware requirements

| Item | Notes |
|---|---|
| ESP32-S3 development board | Must be an S3 — see below |
| 2 × Adafruit MCP4728 | Quad 12-bit I²C DAC, both at address `0x60` |
| 6-channel relay module | Active LOW |
| Xbox wireless controller | Any Bluepad32-supported gamepad should work |
| Target vehicle | <!-- TODO --> _TODO: name the vehicle (make / model / year)_ |

**Why an ESP32-S3 specifically:** the relay outputs use GPIO 37–42. On the original ESP32,
GPIO 34–39 are input-only, so three of those relays could not be driven. The ESP32-S2 is
ruled out for a different reason — it has no Bluetooth radio at all, which is why the
`.skip.esp32s2` marker sits next to the sketch.

> **Power note:** the calibration voltages above are self-consistent with a DAC full-scale
> reference of roughly **4.59 V**, not 5.00 V. See [Known limitations](#known-limitations).

## Software requirements

- **Arduino IDE** (or arduino-cli)
- **Bluepad32 ESP32 board package** — Bluepad32 is distributed as its own ESP32 board
  package rather than a plain library. Add its Boards Manager URL, install the package, and
  select the Bluepad32 variant of your ESP32-S3 board.
  <!-- TODO --> _TODO: record the exact Bluepad32 version used._
- **Adafruit MCP4728** library (installs `Adafruit_BusIO` as a dependency)
  <!-- TODO --> _TODO: record the exact library version used._

<!-- TODO --> _TODO: record the ESP32 Arduino core version used._

## Build and flash

1. Install the Bluepad32 board package and the Adafruit MCP4728 library (above).
2. Open `ControllerReader/ControllerReader.ino`.
3. Select your Bluepad32-flavoured ESP32-S3 board and its serial port.
4. Upload.
5. Open the Serial Monitor at **115200 baud**. You should see
   `Dual DAC System Ready. RT=Gas, LT=Brake, D-Pad=Steer, RB=Toggle Mode.`
   If either DAC is missing you will instead see a `MCP4728 Not Found` line naming the bus.
6. Put the controller into pairing mode. `BP32.forgetBluetoothKeys()` runs on every boot, so
   the controller must be re-paired after each power cycle.

The serial output is formatted for the **Arduino Serial Plotter**, which graphs the
accelerator, brake, and both steering signals live.

## Repo layout

```
.
├── ControllerReader/
│   ├── ControllerReader.ino   # entire firmware
│   └── .skip.esp32s2          # marks the sketch as un-buildable for ESP32-S2 (no Bluetooth)
├── docs/                      # screenshots and diagrams for this README
├── LICENSE
└── README.md
```

The sketch folder name must match the `.ino` filename — that is an Arduino requirement, not
a stylistic choice.

Demo videos and the team presentation are deliberately excluded from version control; see
`.gitignore`.

## Known limitations

- **Steering is three-position, not proportional.** The D-pad gives full-left, center, and
  full-right only. The analog stick is not read, so there is no partial steering angle.
- **Serial-plotter voltages read ~9 % high.** The plotter converts DAC counts with
  `× 5.0 / 4095`, but the calibration constants fit a full-scale of ≈ 4.59 V. The values
  *written to the DACs are correct* — only the numbers printed to serial are inflated.
  Changing the `5.0` constant to the measured reference voltage fixes the display.
- **A missing DAC does not stop the firmware.** If `begin()` fails the code prints a warning
  and continues, then writes to a DAC that never initialised. On a vehicle this deserves a
  hard stop that refuses to leave manual mode.
- **No stale-data timeout.** The failsafe triggers on Bluetooth *disconnect*. A controller
  that stays connected but stops sending updates leaves the last commanded values latched.
- **No brake-over-throttle interlock.** Both triggers are mapped independently, so pulling
  both sends accelerator and brake signals simultaneously.
- **Re-pairing required every boot**, because the firmware clears stored Bluetooth keys in
  `setup()`.
- **Calibration is vehicle-specific.** Every constant here was measured on one car. They
  will not transfer to another vehicle without recalibration.
- **No schematic or PCB.** The build is point-to-point wiring; no CAD files exist.

## Credits

Built as an AME2 capstone project (Team 1). The capstone was team work; the controller
firmware in this repository is my own contribution.

<!-- TODO: if you want to name teammates or credit specific subsystems, add them here -->

## License

MIT — see [LICENSE](LICENSE).
