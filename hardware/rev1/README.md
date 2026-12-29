# Drive-by-wire controller PCB, rev 1

4-layer, 100 x 80 mm. Open `dbw-controller.kicad_pro` in KiCad 9 or newer.
Firmware for this board is in `ControllerReaderPCB/`. The original `ControllerReader/` sketch will **not** work on it: the pins, relay polarity and DAC scaling are different.

> Not built or tested yet. Not safety certified. Private ground only, with a driver in the seat.

![Board](board-top.png)

## Connections

| Connector | Pin | Wire |
|---|---|---|
| **J1** | 1 | +12 V, ignition switched, through an inline 2 A fuse |
| | 2 | Chassis ground |
| | 3, 4 | Normally-closed E-stop button (pressing it opens the loop) |
| **J3** from sensors | 1 to 6 | ACC A, ACC B, BRK A, BRK B, STR A, STR B |
| | 7 | Car **sensor** ground (not chassis) |
| **J4** to car computer | 1 to 6 | Same order as J3 |

Mating plugs (Phoenix Contact): J1 `1778001`, J4 `1778027`, J3 is the 7-way MSTB 2,5/7-STF-5,08 (confirm its order number before buying).

## What drops the relays

Power loss, E-stop pressed or its wire cut, about 100 ms without a watchdog pulse, ESP32 reset, or manual mode. With the relays off, each sensor connects to the car computer through relay contacts only.
After an E-stop the relays stay off until the right bumper is pressed again.

**Dropping to manual also releases a brake that was applied by the gamepad.** The driver must be ready on the real pedal.

## Ordering

1. Upload `fab/dbw-controller-rev1-gerbers.zip`: 4 layers, 1.6 mm, 1 oz.
2. Turn on assembly (top side), then upload `fab/bom-jlcpcb.csv` and `fab/cpl-jlcpcb.csv`.
3. **Check the rotation of every IC, diode, relay and LED in the preview.** Fab part libraries often differ from KiCad by 90 or 180 degrees. Match pin 1 and the diode bars to the silkscreen.
4. Hand-solder J1, J3, J4 and (optional) J5.

## Bring-up, on the bench, car NOT connected

| Step | Do this | Expect |
|---|---|---|
| 1 | No power: check J3-1 to J4-1, through J3-6 to J4-6 | Under 1 ohm each, and no shorts between channels |
| 2 | Bench supply at 12 V, 0.3 A limit, on J1-1 and J1-2 | TP1 about 12 V, TP2 4.9 to 5.1 V, TP3 3.2 to 3.4 V |
| 3 | Flash over USB-C (USB CDC On Boot: Enabled, PSRAM: Disabled) | "Ready" on the serial monitor |
| 4 | Short J1-3 to J1-4 | ARMED LED on, TP5 about 4.6 V |
| 5 | Measure TP6 to TP11 at idle | 0.43, 0.79, 3.52, 1.53, 2.50, 2.57 V |
| 6 | Correct the calibration numbers in the sketch | Within 20 mV (the DAC reference alone can be off by 2 %) |
| 7 | Press RB, then open the J1-3/4 loop | Relays click on, then off. Closing the loop must not turn them back on |
| 8 | Press RB, then hold RESET | Relays drop |
| 9 | Hold the gas steady with no other input for 5 s | Shows whether your controller goes quiet. If so, gas goes to idle after 1 s |

Then, in the car with the drive wheels off the ground: confirm normal pedals and steering work with the board unpowered, before ever pressing RB.

## Known limits

- **Surges:** D1 handles fast spikes and reverse battery. A full alternator load dump could destroy it. It should fail short and blow the fuse, which leaves the car stock.
- **Steering right** needs 4.10 V and the DAC tops out at 4.095 V.
- One relay driver failing on, or a welded relay, is not detected. The E-stop covers a failed driver, but not a welded contact.
- A hung Bluetooth link that still reports "connected" cuts gas but holds the brake and steering.
