# أشياء معدية تنتقل إليك دون أن تلمسك! (Things that spread to you without touching you)

A 93-second vertical (1080×1920, 30 fps) scientific motion-graphics film, made entirely in code:
3D (Three.js) holographic figures, an illustrative point-cloud brain, light lines that show who is watching whom,
large Arabic titles, and a soundtrack synthesized with numpy. No stock footage, no AI-generated images.

| File | What it is |
|---|---|
| `out/social-contagion.mp4` | the finished film: narration in the owner's cloned ElevenLabs voice, captions, sound effects |
| `voice/01.mp3` … `10.mp3` | the narration, one clip per scene (ElevenLabs, eleven_v4) |
| `timing.py` → `timing.json` | stretches each scene to hold its voice clip; caption times come from ElevenLabs word timings |
| `narration.srt` | the captions with their final timings |
| `index.html` + `film.js` | the film: every frame is `renderAt(t)` |
| `capture.mjs` | renders frames with headless Chromium and pipes them to ffmpeg |
| `audio.py` | the soundtrack (drone, transitions, heartbeat, applause…) |

## Scenes

| Film time (s, before fitting to the voice) | Scene | Type label on screen |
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
python3 -I timing.py              # fit scenes to the voice clips -> timing.json
node capture.mjs --stills 8.5,13.5,50          # check frames -> out/stills/
node capture.mjs --out out/video-silent.mp4    # ~12 min on CPU
python3 -I audio.py out/audio.wav     # effects + music, ducked under the voice
ffmpeg -i out/video-silent.mp4 -i out/audio.wav -c:v copy -c:a aac -b:a 192k -shortest out/social-contagion.mp4
```

## Changing the voiceover

Replace a clip in `voice/` (same number), run `timing.py`, render again, then `audio.py` and the ffmpeg line.
If you change the words, also update `CAPS` in `film.js` and the word start times in `LINES` in `timing.py`.
