# Cubefold

[Open the 5×5 cube solver on GitHub Pages](https://absholem.github.io/cubefold/)

Cubefold turns six face photos into an animated, step-by-step solution for a 5×5 cube. It runs in a phone or desktop browser. You can also enter the sticker colors by hand or try a sample cube.

## Scan and solve

1. Start with the green center facing you and the white center on top. Follow the orientation shown for each face. Rotate the whole cube between photos and keep its layers together.
2. Align the four grid handles with the face corners and select **Save scan**. Scan all six faces before correcting colors. The app refines earlier readings as new faces come in.
3. Review any uncertain stickers. Tap a face to edit or rotate it. Manual corrections stay fixed when you scan another face.
4. Select **Solve cube**. Start in the original orientation and use **Next** to see each move, or play the animation automatically.

The guide uses a standard six-color scheme. If your right center is pink instead of red, scan it in the red position. The app displays it as red.

## How it works

- The scanner samples the inside of each sticker, reduces the influence of glare and dark seams, and estimates the lighting in each photo. It learns a palette from the centers and other stickers across the cube.
- The review step checks color counts, piece types, and orientation. It can suggest corrections for ambiguous colors and rotated photos. Strong reflections, missing stickers, or the wrong face orientation can still require a retake.
- The solver uses a two-phase search for the corners and middle edges and three-piece cycles for outer edges and centers. It replays the solution against all 150 stickers before showing the moves. Solutions are not guaranteed to be the shortest possible.
- Photos are processed on the device. The app saves color readings and solve progress in the current browser. **Start over** clears the current scan and solution.

## Run locally

The app is plain HTML, CSS, and JavaScript. Serve the contents of `dist/` from an HTTP server. With Python 3 installed, run this command from the repository root.

```sh
python3 -m http.server 8000 --directory dist
```

Open [localhost on port 8000](http://localhost:8000). For a phone accessing a remote host, use HTTPS for live camera access. Photo upload and manual entry are available when live camera access is unavailable. The desktop QR code opens the GitHub Pages site on your phone.

## GitHub Pages

GitHub Pages serves the root of the `gh-pages` branch. To publish a new release, copy the contents of `dist/` from `main` to the root of `gh-pages` and keep the `.nojekyll` file. Changes to `main` alone do not update the live site.

## Tests

With a recent Node.js release and npm installed, run the test suite from the repository root. No package installation is needed.

```sh
npm test
```

The suite covers generated face images, lighting changes, manual overrides, orientation repair, piece permutations, and randomized solution replay. The lighting tests use synthetic images. Real camera results depend on the cube and lighting.

## Move notation

| Move | Meaning |
| --- | --- |
| R, L, U, D, F, B | Turn the right, left, top, bottom, front, or back face clockwise as seen from that face. |
| R′ | Turn the right face counterclockwise. |
| R2 | Turn the right face 180 degrees. |
| 2R | Turn only the second layer from the right. |
| 3R | Turn only the middle layer in the same direction as R. |

## Font credits

The bundled DM Sans files are distributed under the [SIL Open Font License](dist/fonts/OFL.txt).
