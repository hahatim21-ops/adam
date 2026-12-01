# Making the two extra images (1A-bg.png and 1B.png)

Both start from the jeep painting: `IMG_7887.PNG` in the `adam` folder (the same picture as `assets/1A.PNG`).
Use the app that made the paintings (Gemini) so the watercolour style matches.

## 1A-bg.png — the scene without the jeep and family

1. Open a new Gemini chat, attach `IMG_7887.PNG`, and paste:

> Edit this exact watercolour painting. Remove the green safari jeep and all three people (the mother, the father and the baby boy), together with all the luggage, bags, bedrolls, the spare tyre and the dark shadow under the jeep. Fill the empty space with what would be behind them: continue the dirt road, the golden savanna grass, the distant purple hills, the small acacia trees and the glowing sunset sky, in exactly the same watercolour style, colours and soft lighting. Keep everything else exactly where it is and the same size: the big acacia tree on the left, the curving road on the left, the waterhole on the right, the tall grass in the foreground and the sky. Same framing and same wide 16:9 size. Do not add any people, animals, vehicles or text.

2. Check that nothing of the jeep is left (no wheel, shadow or bag) and that the tree, road and waterhole haven't moved. If they have, ask: *"Keep the composition identical to the original; only remove the jeep, the people and their shadow."*
3. Download it at full size and save it as **`1A-bg.png`** in this `assets` folder.

## 1B.png — Adam looking through his binoculars

1. Open a **new** Gemini chat, attach `IMG_7887.PNG` again (the original, not 1A-bg), and paste:

> Edit this exact watercolour painting and change only the baby boy sitting in the middle seat. He now lifts his binoculars up to his eyes with both little hands and looks through them towards us, still smiling — his happy open mouth and rosy cheeks are visible below the binoculars. Keep his pith helmet, his hair, his safari shirt and shorts, his seat and his boots exactly the same. Do not change the mother, the father, the jeep, the luggage or the background in any way: same positions, sizes, colours and watercolour style. Same framing and same wide 16:9 size. No text.

2. Check that Mum and Dad look exactly the same and that Adam is still in the same seat at the same size. If anything else changed, ask: *"Only change the baby's arms and binoculars; keep everything else identical."*
3. Download it at full size and save it as **`1B.png`** in this `assets` folder.

## Then

Tell Claude the files are in place (or run `python tools/prepare_assets.py jeep adam`, then `npm run build`).
The pipeline lines each image up with the original automatically and only uses the part it needs:
the background behind the jeep from 1A-bg, and Adam's area from 1B. So small shifts or slight colour
differences from the AI don't matter.
