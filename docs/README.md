# docs/

Drop README images here. Nothing in this folder is generated automatically — I did not
fabricate any images, and there are no CAD files in this project to export from.

## What's worth adding, in priority order

| File to create | Where it comes from | Why it earns its place |
|---|---|---|
| `demo.gif` | 3–6 s cut from `CarDrivingWithController.mp4` | The single highest-value asset. A looping GIF plays inline on GitHub; an MP4 does not. Keep it under ~5 MB. |
| `wiring.jpg` | Photo of the actual build | Shows the two DACs, the relay board, and the ESP32-S3 wired up. Real hardware photos read as credible immediately. |
| `harness.jpg` | Photo of the relay tap into the vehicle harness | Makes the "intercept the sensor lines" idea concrete. |
| `plotter.png` | Screenshot of the Arduino Serial Plotter while driving | Shows the complementary signal pairs moving against each other — this is the technically impressive view. |
| `block-diagram.png` | Likely already a slide in `Final Presentation AME2 Team 1.pptx` | Export the slide as PNG rather than redrawing it. |

## How to reference them

Once a file is here, add it to the main `README.md`:

```markdown
![Driving demo](docs/demo.gif)
![Wiring](docs/wiring.jpg)
```

## Making the GIF

There's no ffmpeg installed on the machine this was set up on. Either install it:

```bash
ffmpeg -ss 00:00:05 -t 4 -i CarDrivingWithController.mp4 -vf "fps=12,scale=640:-1" -loop 0 docs/demo.gif
```

...or use any online MP4-to-GIF converter. Keep it short and small — a 4-second, 640 px-wide
clip is plenty.

## A note on the presentation

`Final Presentation AME2 Team 1.pptx` is currently gitignored (7 MB, team-authored). If a
slide from it is worth showing, export that one slide as a PNG into this folder instead of
committing the whole deck.
