# Fit the film to the narration: each film segment is stretched to hold its voice clip.
# Writes timing.json (segment map, caption times, end-card times, voice placement) for film.js and audio.py.
# python3 -I timing.py
import json, subprocess
SEG = [(0, 7), (7, 17), (17, 26), (26, 35), (35, 44), (44, 49), (49, 55), (55, 61.4), (61.4, 65.5), (65.5, 72)]
# start time (s, inside its clip) of each caption line, in CAPS order; from ElevenLabs word timings
LINES = [[0, 6.36], [0, 2.16, 7.36], [0, 1.92, 6.64], [0, 2.08], [0, 2.04, 7.0], [0, 2.32], [0, 2.32], [0, 2.56], [0], []]
END_CARD = [0, 1.08, 4.12]  # «هل لاحظت؟» / «أنت تتأثر…» / «تابعنا…» inside clip 10
TAIL = 0.4
dur = lambda f: float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]))
seg, caps, voice, o = [], [], [], 0.0
for i, (f0, f1) in enumerate(SEG):
    lead = 0.45 if i == 0 else 0.3
    d = dur(f'voice/{i + 1:02d}.mp3'); o1 = o + max(f1 - f0, lead + d + TAIL)
    seg.append([f0, f1, round(o, 3), round(o1, 3)]); v0 = o + lead; voice.append([f'voice/{i + 1:02d}.mp3', round(v0, 3)])
    st = LINES[i]
    for k, s in enumerate(st):
        caps.append([round(v0 + s, 3), round(v0 + st[k + 1] - 0.05 if k + 1 < len(st) else min(v0 + d + 0.3, o1 - 0.1), 3)])
    o = o1
f0, f1, a, b = seg[-1]
end = [round(f0 + (voice[-1][1] + s - a) * (f1 - f0) / (b - a), 3) for s in END_CARD]
assert len(caps) == 20 and all(c[0] < c[1] for c in caps), caps
json.dump({'duration': round(o, 3), 'seg': seg, 'caps': caps, 'end': end, 'voice': voice}, open('timing.json', 'w'), indent=1)
print('duration', round(o, 2))
