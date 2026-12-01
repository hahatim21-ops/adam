# Adam's Wild ONE — animated invitation

A ~24-second watercolour storybook film (jeep → binoculars → living savanna → party) that ends on the
invitation, followed by the party details, calendar links and a WhatsApp RSVP.

## Edit the details
Everything tunable is in `src/config.js`: party details (anything in `[brackets]` is still a placeholder),
scene timings, camera framing for landscape and portrait, and the gentle "living painting" motions.
Shared source-pixel coordinates (wheels, lenses, party elements…) live in `src/geometry.json`.

## Run it
```
npm install
npm run dev        # http://127.0.0.1:5173   (add ?debug for the scrubber and outlines)
npm run build      # writes the finished site to dist/
```

## Regenerate the images
Put the paintings in `assets/` (1A, 2A, 3A, 4A — any case; optional 1A-bg.png and 1B.png), then:
```
python tools/prepare_assets.py           # needs Pillow, numpy, opencv-python, rembg
```
It never modifies the source files. Check `tools/debug/*.png` to eyeball the masks.

## The two video clips (scenes 1 and 2)
The jeep driving in and Adam lifting his binoculars are video clips. Their sources live in
`assets/video/` (`drive-source.mp4`, `adam-source.mp4`). After replacing either one, run
```
python tools/prepare_video.py      # trims, compresses, makes the blurred side fills and soundtracks
```
In/out points are at the top of that script; the timings on screen (cut, push-in, dive into the
binoculars) are in `video` inside `src/config.js`. Add `?paintings` to the address to see the older
version where the jeep painting itself drives in.

## Sound
Drop files into `public/audio/` (see the README there): `music.mp3`, `ambience.mp3`, `engine.mp3`.
Missing files are skipped. Sound starts only after the guest taps "Start the Safari".

## Check it
`npm run shots` (with the dev server running) saves screenshots at key moments for phone and desktop
sizes into `test-output/`; add `--video` for real-time recordings.

## Deploy for free
Run `npm run build`, then publish the `dist/` folder:
- **Netlify Drop** — drag the `dist` folder onto https://app.netlify.com/drop.
- **Vercel** — `npx vercel` in this folder (build command `npm run build`, output `dist`).
- **GitHub Pages** — push the repo, then publish `dist/` (e.g. with the `actions/deploy-pages` workflow).

After deploying, change `og:image` in `index.html` to the full address of `og.jpg`
(e.g. `https://your-site.netlify.app/og.jpg`) so WhatsApp shows the preview picture.
