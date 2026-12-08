# Soundtrack

All five songs are from OpenGameArt.org and released under CC0 (public domain dedication).
Credit is not required, but here it is anyway: thank you to the composers.

| Song | Composer | Source |
|---|---|---|
| Funky House | Of Far Different Nature | https://opengameart.org/content/funky-house |
| Happy Ukulele Island Surfing Theme | Tarush Singhal | https://opengameart.org/content/happy-ukelele-island-surfing-theme |
| Rhythm Garden | congusbongus | https://opengameart.org/content/rhythm-garden |
| Rhythm Factory | Zane Little Music | https://opengameart.org/content/rhythm-factory |
| Funked Up | Joth | https://opengameart.org/content/funked-up |

`tools/audio/make_sfx.py` loudness-matches them, finds their beat grids with librosa (the crowd and HUD
pulse to the beat), and writes them to `public/audio/song_*.mp3`.
