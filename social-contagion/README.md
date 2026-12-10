# أشياء معدية تنتقل إليك دون أن تلمسك! (Things that spread to you without touching you)

A 72-second vertical (1080×1920, 30 fps) scientific motion-graphics film, made entirely in code:
3D (Three.js) holographic figures, an illustrative point-cloud brain, light lines that show who is watching whom,
large Arabic titles, and a soundtrack synthesized with numpy. No stock footage, no AI-generated images.

| File | What it is |
|---|---|
| `out/social-contagion.mp4` | the finished film (on-screen captions + sound effects, **no narrator yet**) |
| `narration.srt` | the narration lines with their timings, for recording the voiceover or importing into CapCut |
| `index.html` + `film.js` | the film: every frame is `renderAt(t)` |
| `capture.mjs` | renders frames with headless Chromium and pipes them to ffmpeg |
| `audio.py` | the soundtrack (drone, transitions, heartbeat, applause…) |

## Scenes

| Time (s) | Scene | Type label on screen |
|---|---|---|
| 0–7 | Intro: one person, a crowd, light lines between them; title «العدوى الاجتماعية!» | — |
| 7–17 | Yawning: A yawns → a line shows B seeing it → B's brain (illustrative, labelled as such) → B yawns | عدوى سلوكية |
| 17–26 | Laughter spreads person to person (sound rings) | عدوى سلوكية وعاطفية |
| 26–35 | Itching: skin close-up with sensory points, then an observer starts scratching | عدوى سلوكية |
| 35–44 | Fear: one face changes, the crowd picks it up; «العدوى العاطفية» | عدوى عاطفية |
| 44–49 | A smile answers a smile | محاكاة تعبيرات الوجه |
| 49–55 | Applause: one person, then the whole hall | عدوى سلوكية جماعية |
| 55–72 | Mirroring, freeze frame, closing network, end card | محاكاة اجتماعية |

## Rebuild

```bash
npm install                       # three + the Cairo Arabic font
node capture.mjs --stills 8.5,13.5,50          # check frames -> out/stills/
node capture.mjs --out out/video-silent.mp4    # ~12 min on CPU
python3 -I audio.py out/audio.wav
ffmpeg -i out/video-silent.mp4 -i out/audio.wav -c:v copy -c:a aac -b:a 192k -shortest out/social-contagion.mp4
```

## Adding the voiceover

Record or generate the Arabic narration line by line, using `narration.srt` for the timings (each line must fit its window).
In CapCut, put the voice above the film's audio and lower the film's track by about 8–10 dB.
To change the timing, edit `CAPS` (and the scene times) in `film.js`, then render again.
