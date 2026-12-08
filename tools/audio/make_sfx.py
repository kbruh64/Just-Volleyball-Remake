"""
Spike Beach - procedural sound design + librosa mastering pass.

    python tools/audio/make_sfx.py public/audio

1. Synthesizes every sound effect and a beach-groove music loop from scratch with numpy (no samples).
2. Uses librosa to master them:
     * librosa.effects.trim       -> strip leading/trailing silence
     * librosa.onset.onset_detect -> find the transient so the game can start playback exactly on it
     * librosa.feature.rms        -> loudness-normalize every effect to a common RMS target
     * librosa.beat.beat_track    -> tempo + beat grid of the music, which drives crowd bounce / HUD pulse
3. Writes WAVs (effects), an MP3 (music, via ffmpeg if present) and audio/manifest.json.
"""
import json
import os
import shutil
import subprocess
import sys

import librosa
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 44100
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "public/audio")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def t_axis(dur):
    return np.arange(int(SR * dur)) / SR


def env(dur, a=0.002, d=0.1, curve=4.0):
    t = t_axis(dur)
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) * curve / max(d, 1e-4))
    return e


def bp(x, lo, hi, order=2):
    sos = butter(order, [lo, hi], btype="bandpass", fs=SR, output="sos")
    return sosfilt(sos, x)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, btype="lowpass", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, btype="highpass", fs=SR, output="sos"), x)


def noise(dur):
    return rng.standard_normal(int(SR * dur))


def sine_sweep(dur, f0, f1):
    t = t_axis(dur)
    f = f0 * (f1 / f0) ** (t / dur)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def pad(x, dur):
    n = int(SR * dur)
    return np.pad(x, (0, max(0, n - len(x))))[:n]


def mix(*xs):
    n = max(len(x) for x in xs)
    return sum(np.pad(x, (0, n - len(x))) for x in xs)


# ------------------------------------------------------------------ effects
def reflections(y, taps=((0.011, 0.22), (0.024, 0.14), (0.051, 0.07), (0.083, 0.035))):
    """outdoor early reflections (sand, stands, net posts) - gives hits a sense of space."""
    out = np.pad(y, (0, int(SR * (max(d for d, _ in taps) + 0.02))))
    for d, g in taps:
        i = int(d * SR)
        out[i:i + len(y)] += lp(y, 3500) * g
    return out


def modal(freqs, decays, amps, dur):
    t = t_axis(dur)
    out = np.zeros_like(t)
    for f, d, a in zip(freqs, decays, amps):
        out += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) * np.exp(-t / d)
    return out


def ball_hit(pitch=1.0, power=0.4, palm=1.0, dur=0.42):
    """volleyball contact: bladder 'pock' (membrane modes) + low body thump + palm skin slap + flesh."""
    base = rng.uniform(560, 640) * pitch
    pock = modal([base * r for r in (1, 1.59, 2.14, 2.65, 3.42)], [0.024, 0.015, 0.011, 0.008, 0.006],
                 [1, 0.55, 0.38, 0.25, 0.15], dur)
    body = sine_sweep(dur, 210 * pitch * (1 + power * 0.25), 80 * pitch) * env(dur, 0.0008, 0.045 + power * 0.09, 5)
    slap = hp(noise(dur), 2000) * env(dur, 0.0002, 0.005 + 0.004 * palm, 6) * 0.8 * palm
    flesh = bp(noise(dur), 350, 1500) * env(dur, 0.0005, 0.018, 5) * 0.55
    y = pock * 0.75 + body * (0.55 + power * 0.95) + slap + flesh
    if power > 0.7:  # big hits get driven and a deep boom
        y = y + sine_sweep(dur, 95, 42) * env(dur, 0.001, 0.2, 4) * power * 0.7
        y = np.tanh(y * (1 + power)) / np.tanh(1 + power)
    return reflections(y)


def air(dur=0.35, lo=300, hi=2400, rise=True):
    """moving air: noise through a band that sweeps up (or down)."""
    t = t_axis(dur)
    n = noise(dur)
    shape = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.5
    out = np.zeros_like(t)
    bands = 8
    for k in range(bands):
        c = lo * (hi / lo) ** (k / (bands - 1))
        pos = t / dur if rise else 1 - t / dur
        w = np.exp(-((np.log(c / lo) / np.log(hi / lo) - pos) / 0.18) ** 2)
        out += bp(n, c * 0.82, c * 1.22) * w
    return out * shape


def sand_crunch(dur=0.5, density=1400, bright=1.0, thud=0.8):
    """granular sand: hundreds of tiny grains + a soft low thud."""
    n = int(SR * dur)
    y = np.zeros(n)
    e = env(dur, 0.003, dur * 0.3, 3)
    for _ in range(int(density * dur)):
        L = int(rng.integers(16, 140))
        i = int(rng.integers(0, max(1, n - L)))
        y[i:i + L] += rng.standard_normal(L) * np.hanning(L) * e[i] * rng.uniform(0.15, 1)
    y = bp(y, 280, min(9000, 5200 * bright))
    return y + lp(noise(dur), 260) * env(dur, 0.002, 0.06, 4) * thud


def whistle(dur=0.9):
    t = t_axis(dur)
    rattle = 1 + 0.04 * np.tanh(4 * np.sin(2 * np.pi * (26 + 4 * t) * t))  # pea rattle
    f = 3050 * rattle * (1 - 0.02 * np.exp(-t * 20))
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.25 * np.sin(2 * np.pi * np.cumsum(2 * f) / SR)
    breath = bp(noise(dur), 2200, 5200) * 0.3
    e = np.minimum(1, t / 0.015) * np.minimum(1, (dur - t) / 0.06)
    return reflections((tone * 0.8 + breath) * e, ((0.06, 0.18), (0.13, 0.1), (0.22, 0.05)))


VOWELS = {"a": (800, 1200), "o": (500, 900), "u": (350, 800), "e": (500, 1900), "ah": (700, 1100)}


def voice(dur, f0, vowel, start, glide, decay):
    t = t_axis(dur)
    f = f0 * (1 + glide * np.clip((t - start) / 1.0, 0, 1)) * (1 + 0.012 * np.sin(2 * np.pi * 5.5 * t + rng.uniform(0, 6)))
    saw = 2 * ((np.cumsum(f) / SR) % 1) - 1
    f1, f2 = VOWELS[vowel]
    v = bp(saw, f1 * 0.8, f1 * 1.25) + 0.6 * bp(saw, f2 * 0.85, f2 * 1.18)
    ve = np.clip((t - start) / 0.12, 0, 1) * np.exp(-np.maximum(0, t - start) * decay)
    return v * ve


def crowd(dur=2.6, excite=1.0, vowel="ah", glide=(0.0, 0.35), claps=True, whistles=0):
    t = t_axis(dur)
    roar = bp(noise(dur), 250, 2600) * 0.55
    voices = np.zeros_like(t)
    for _ in range(40):
        voices += voice(dur, rng.uniform(130, 330) * (1 + 0.2 * excite), rng.choice([vowel, vowel, "a", "o"]),
                        rng.uniform(0, 0.35), rng.uniform(*glide), rng.uniform(0.5, 1.5)) * rng.uniform(0.25, 1)
    shape = np.minimum(1, t / 0.1) * np.exp(-t * 0.85)
    y = (roar + voices * 0.5) * shape
    if claps:
        c = np.zeros_like(t)
        for _ in range(int(110 * excite)):
            i = int(rng.uniform(0.05, dur * 0.9) * SR)
            L = int(0.025 * SR)
            if i + L < len(c):
                c[i:i + L] += bp(rng.standard_normal(L), 900, 4200) * np.exp(-np.arange(L) / (0.005 * SR)) * rng.uniform(0.2, 0.8)
        y += c * np.exp(-t * 0.6) * 0.9
    for _ in range(whistles):  # fan whistles
        st = rng.uniform(0.1, dur * 0.5)
        d = rng.uniform(0.35, 0.7)
        tt = t_axis(d)
        f = rng.uniform(1700, 2600) * (1 + 0.25 * np.sin(np.pi * tt / d))
        w = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / d) * 0.35
        i = int(st * SR)
        y[i:i + len(w)] += w[: len(y) - i]
    return y


def chime(notes=(0, 4, 7, 12), step=0.07, base=880, dur=0.9, bell=0.12):
    out = np.zeros(int(SR * dur))
    for k, n in enumerate(notes):
        f = base * 2 ** (n / 12)
        seg_dur = dur - k * step
        t = t_axis(seg_dur)
        tone = (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) + bell * np.sin(2 * np.pi * 2.76 * f * t)
                + 0.08 * np.sin(2 * np.pi * 5.4 * f * t))
        s = tone * env(seg_dur, 0.002, 0.25, 4)
        i = int(k * step * SR)
        j = min(len(out), i + len(s))
        out[i:j] += s[: j - i]
    return reflections(out, ((0.09, 0.2), (0.17, 0.1)))


def ui_tick(f=1400, dur=0.06):
    t = t_axis(dur)
    return np.sin(2 * np.pi * f * t) * env(dur, 0.001, 0.02, 5) + hp(noise(dur), 4000) * env(dur, 0.0002, 0.003, 5) * 0.3


def net_rustle(dur=0.6):
    t = t_axis(dur)
    am = 0.55 + 0.45 * np.sin(2 * np.pi * 21 * t + 3 * np.sin(2 * np.pi * 6 * t)) * np.exp(-t * 3)
    cord = modal([180, 271, 395], [0.12, 0.08, 0.05], [0.5, 0.3, 0.2], dur)  # the tape twanging
    return mix(bp(noise(dur), 600, 5000) * am * env(dur, 0.003, 0.2, 3) + cord * 0.6, ball_hit(0.8, 0.3, 0.3) * 0.35)


def countdown_beep(f=660, dur=0.18):
    t = t_axis(dur)
    sq = np.sign(np.sin(2 * np.pi * f * t)) * 0.5 + np.sin(2 * np.pi * f * t) * 0.5
    return lp(sq, 4000) * env(dur, 0.002, 0.09, 3)


def charge(dur=0.6):
    """wind-up: rising tone with tremolo over rising air."""
    t = t_axis(dur)
    f = 220 * (4.2 ** (t / dur))
    trem = 0.6 + 0.4 * np.sin(2 * np.pi * (8 + 18 * t / dur) * t)
    tone = (np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.3 * np.sin(2 * np.pi * np.cumsum(f * 2.01) / SR)) * trem
    return tone * np.minimum(1, t / 0.05) * np.minimum(1, (dur - t) / 0.05) * 0.6 + air(dur, 400, 4000) * 0.7


def fire_roar(dur=1.0):
    t = t_axis(dur)
    roar = lp(noise(dur), 900) * env(dur, 0.01, 0.35, 3) * 1.2
    crackle = np.zeros_like(t)
    for _ in range(160):
        i = int(rng.uniform(0, dur * 0.8) * SR)
        L = int(rng.integers(30, 200))
        if i + L < len(crackle):
            crackle[i:i + L] += hp(rng.standard_normal(L), 2500) * np.exp(-np.arange(L) / (L / 4)) * rng.uniform(0.2, 1)
    boom = sine_sweep(dur, 120, 38) * env(dur, 0.002, 0.3, 4)
    return np.tanh((roar + crackle * 0.5 * np.exp(-t * 2) + boom + air(dur, 200, 1500, rise=False) * 0.6) * 1.5)


def replay_swish(dur=0.7):
    """tape-rewind swish: a falling sweep with a flutter, then a click."""
    t = t_axis(dur)
    f = 2400 * (0.08 ** (t / dur))
    flutter = 1 + 0.08 * np.sin(2 * np.pi * 30 * t)
    tone = np.sin(2 * np.pi * np.cumsum(f * flutter) / SR) * 0.35 * np.exp(-t * 2)
    return mix(tone + air(dur, 300, 5000, rise=False) * 0.9, np.concatenate([np.zeros(int(SR * (dur - 0.05))), ui_tick(900, 0.05)]))


# ------------------------------------------------------------------ meme mode stingers (all synthesized, original)
def saw(f, t):
    ph = np.cumsum(np.broadcast_to(f, t.shape)) / SR
    return 2 * (ph % 1) - 1


def meme_boom(dur=1.4):
    """a huge, slightly blown-out sub drop with a body thump and a long rumble."""
    t = t_axis(dur)
    f = 62 * (0.6 ** (t / dur)) + 8 * np.exp(-t * 30)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.2)
    click = lp(noise(dur), 900) * np.exp(-t * 60) * 0.6
    y = np.tanh((sub + click) * 3.2)
    return reflections(lp(y, 2200), taps=((0.06, 0.25), (0.13, 0.15), (0.21, 0.08)))


def meme_horn(blasts=(0.0, 0.17, 0.34), lens=(0.13, 0.13, 0.55)):
    """party air horn: detuned saw chord, three blasts, the last one long."""
    out = np.zeros(int(SR * (blasts[-1] + lens[-1] + 0.3)))
    for st, ln in zip(blasts, lens):
        t = t_axis(ln)
        bend = 1 + 0.03 * np.minimum(1, t / 0.03) - 0.02 * (t / ln) ** 2
        y = sum(saw(fr * bend, t) for fr in (415, 420, 523, 527, 311)) / 5
        y = np.tanh(bp(y, 250, 4200) * 4) * np.minimum(1, t / 0.008) * np.minimum(1, (ln - t) / 0.03)
        i = int(st * SR)
        out[i:i + len(y)] += y
    return reflections(out)


def meme_sad():
    """four descending trombone-ish notes, the last one wobbling sadly."""
    notes = [(233.1, 0.0, 0.34), (220.0, 0.38, 0.34), (207.7, 0.76, 0.34), (196.0, 1.14, 1.0)]
    out = np.zeros(int(SR * 2.4))
    for f0, st, ln in notes:
        t = t_axis(ln)
        vib = 1 + (0.025 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.25) if ln > 0.5 else 0)
        y = saw(f0 * vib, t)
        # the "wah": the filter opens and closes on every note like a plunger mute
        e = np.minimum(1, t / 0.05) * np.minimum(1, (ln - t) / 0.08)
        bright = 500 + 1600 * np.sin(np.pi * np.clip(t / ln, 0, 1)) ** 0.7
        lo = lp(y, 700) * (1 - bright / 2100) + lp(y, 2200) * (bright / 2100)
        i = int(st * SR)
        out[i:i + len(y)] += np.tanh(lo * 1.5) * e
    return reflections(out)


def meme_scratch(dur=0.55):
    """record scratch: the needle drags back and forth over a beat."""
    t = t_axis(dur)
    # speed of the "record": forward, hard back, forward
    sp = np.interp(t, [0, 0.1, 0.22, 0.34, 0.55], [1.0, -1.6, 1.3, -0.6, 0.0])
    f = 300 + 1800 * np.abs(sp)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.4
    grit = bp(noise(dur), 900, 6000) * (0.25 + 0.75 * np.abs(sp))
    y = (tone + grit) * np.minimum(1, (dur - t) / 0.06)
    return np.tanh(y * 1.8)


def meme_ding():
    """bright 'nailed it' ding with a sparkle on top."""
    return mix(chime((0, 12), 0.0, 1318, 1.2, bell=0.4), np.pad(chime((7, 12, 19, 24), 0.035, 2093, 0.6) * 0.45, (int(0.06 * SR), 0)))


def make_effects():
    E = {}
    V = {}  # variants: name -> list of signals (first one is the base name)
    V["bump"] = [ball_hit(1.0, 0.35, 1.0) for _ in range(3)]
    V["set"] = [ball_hit(1.18, 0.2, 0.6) * 0.85 for _ in range(3)]
    V["spike"] = [mix(ball_hit(0.92, 1.0, 1.4, 0.6), np.pad(air(0.3, 500, 3000, rise=False), (int(0.015 * SR), 0)) * 0.35)
                  for _ in range(3)]
    V["serve"] = [ball_hit(1.0, 0.65, 1.2, 0.5) for _ in range(3)]
    V["tip"] = [ball_hit(1.35, 0.1, 0.5, 0.25) * 0.6 for _ in range(2)]
    V["block"] = [mix(ball_hit(0.85, 0.8, 1.6, 0.5), ball_hit(0.7, 0.4, 1.0, 0.4) * 0.6) for _ in range(2)]
    V["ballsand"] = [mix(sand_crunch(0.55, 1600, 0.9, 1.1), ball_hit(0.7, 0.25, 0.2, 0.3) * 0.5) for _ in range(3)]
    V["step"] = [sand_crunch(0.13, 900, 0.7, 0.5) for _ in range(4)]
    E["sand"] = sand_crunch(0.65, 1500, 1.0, 0.9)
    E["dive"] = mix(air(0.3, 250, 1600), np.pad(sand_crunch(0.6, 2200, 0.9, 1.2), (int(0.2 * SR), 0)))
    E["jump"] = mix(sand_crunch(0.15, 1200, 0.8, 0.6), air(0.25, 400, 2200) * 0.6)
    E["net"] = net_rustle(0.6)
    E["whistle"] = whistle(0.75)
    E["whistle_long"] = whistle(1.3)
    E["cheer"] = crowd(2.8, 1.0, "ah", whistles=1)
    E["cheer_big"] = crowd(3.8, 1.7, "a", (0.05, 0.45), whistles=4)
    E["aww"] = crowd(2.0, 0.4, "o", (-0.3, -0.05), claps=False)
    E["ooh"] = crowd(1.6, 0.7, "u", (0.1, 0.3), claps=False)
    E["perfect"] = chime((0, 7, 12), 0.05, 1046, 0.7)
    E["good"] = chime((0, 4), 0.06, 784, 0.5)
    E["win"] = chime((0, 4, 7, 12, 16, 19, 24), 0.09, 523, 1.6)
    E["ui"] = ui_tick()
    E["ui_ok"] = chime((0, 7), 0.05, 1318, 0.25)
    E["beep"] = countdown_beep(660)
    E["beep_go"] = countdown_beep(990, 0.35)
    E["charge"] = charge(0.6)
    E["charge_full"] = chime((0, 12, 19), 0.03, 1568, 0.45, bell=0.3)
    E["fire"] = fire_roar(1.0)
    E["replay"] = replay_swish(0.7)
    # meme stingers draw no numbers from the shared generator, so adding them leaves every other sound unchanged
    state = rng.bit_generator.state
    E["meme_boom"] = meme_boom()
    E["meme_horn"] = meme_horn()
    E["meme_sad"] = meme_sad()
    E["meme_scratch"] = meme_scratch()
    E["meme_ding"] = meme_ding()
    rng.bit_generator.state = state
    return E, V


# ------------------------------------------------------------------ real recordings (CC0, Freesound)
# When assets/audio_src/freesound/ is present, the gameplay sounds are rebuilt from real recordings, each with a quiet
# synthesized layer underneath for weight. UI chimes, charge, fire, replay and the music stay synthesized.
SRC = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "audio_src", "freesound"))


def rec(sid, start=0.0, dur=None, fade=0.01):
    y, _ = librosa.load(os.path.join(SRC, f"{sid}.wav"), sr=SR, mono=True, offset=start, duration=dur)
    y = y.astype(np.float64)
    y /= np.max(np.abs(y)) + 1e-9
    fi, fo = int(0.002 * SR), int(fade * SR)
    if len(y) > fi + fo:
        y[:fi] *= np.linspace(0, 1, fi)  # no click at the cut
        if fo > 0:
            y[-fo:] *= np.linspace(1, 0, fo)
    return y


def hit_at(sid, t, dur=0.45):
    """one event out of a recording, starting a hair before its (backtracked) onset."""
    return rec(sid, max(0.0, t - 0.004), dur, fade=0.06)


def at(x, off):
    return np.pad(x, (int(off * SR), 0))


def loopify(y, xf=1.0):
    n = int(SR * xf)
    y = y.copy()
    y[:n] = y[:n] * np.linspace(0, 1, n) + y[-n:] * np.linspace(1, 0, n)
    return y[:-n]


def make_real(E, V):
    if not os.path.isdir(SRC):
        print("no recordings in", SRC, "- keeping the synthesized set")
        return False
    slap = {t: hit_at("445673", t, 0.35) for t in (4.08, 2.86, 0.09, 1.90, 1.03, 8.09)}  # palm on skin / ball
    outdoor = [hit_at("497968", 1.93, 0.5), hit_at("497968", 4.12, 0.5)]  # real volleyball contacts, dry
    spikes = [hit_at("816991", 0.35, 0.6), hit_at("813420", 0.64, 0.6)]  # real spikes with a gym tail
    sand = {t: hit_at("384082", t, 0.35) for t in (14.14, 2.21, 13.08, 2.79, 1.52, 8.66, 7.17)}
    whoosh, swing, woosh = rec("60013"), rec("389590"), rec("683101", 0, 0.9, fade=0.2)

    def body(pitch, power, cut=900):  # synth low thump to give the recordings weight
        return lp(ball_hit(pitch, power, 0.0, 0.35), cut)

    V["bump"] = [mix(lp(outdoor[0], 7000), body(1.0, 0.35) * 0.5), mix(lp(outdoor[1], 7000), body(0.95, 0.35) * 0.5),
                 mix(lp(slap[4.08], 5000) * 0.9, body(1.0, 0.4) * 0.7)]
    V["set"] = [mix(hp(slap[t], 250), body(1.2, 0.15, 1200) * 0.25) for t in (2.86, 0.09, 1.90)]
    V["spike"] = [mix(spikes[0], body(0.9, 1.0, 700) * 0.6, at(whoosh, 0.01) * 0.25),
                  mix(spikes[1], body(0.9, 1.0, 700) * 0.6, at(whoosh, 0.01) * 0.25),
                  mix(outdoor[0], slap[4.08] * 0.5, body(0.9, 1.0, 700) * 0.8, at(whoosh, 0.01) * 0.25)]
    V["serve"] = [mix(outdoor[0], body(1.0, 0.65) * 0.5, swing * 0.2), mix(outdoor[1], body(1.0, 0.65) * 0.5, swing * 0.2),
                  mix(slap[4.08], body(1.0, 0.65) * 0.7, swing * 0.2)]
    V["tip"] = [hp(slap[1.03], 400) * 0.7, hp(slap[8.09], 400) * 0.7]
    V["block"] = [mix(spikes[0], slap[2.86] * 0.6, body(0.8, 0.8, 700) * 0.6), mix(spikes[1], slap[4.08] * 0.6, body(0.8, 0.8, 700) * 0.6)]
    V["ballsand"] = [mix(sand[t], lp(ball_hit(0.7, 0.25, 0.0, 0.3), 600) * 0.6, sand_crunch(0.4, 1200, 0.8, 1.0) * 0.3)
                     for t in (14.14, 2.21, 13.08)]
    V["step"] = [sand[t][: int(0.18 * SR)] for t in (2.79, 1.52, 8.66, 7.17)]
    E["sand"] = mix(sand[14.14], at(sand[2.21], 0.08) * 0.6)
    E["dive"] = mix(woosh * 0.6, at(mix(sand[13.08], at(sand[2.79], 0.07) * 0.8, at(sand[1.52], 0.15) * 0.6), 0.18))
    E["jump"] = mix(sand[8.66], swing * 0.35)
    E["whistle"] = rec("538422")
    E["whistle_long"] = rec("218318", 0, 1.6, fade=0.4)
    E["cheer"] = rec("221567", 0.3, 4.0, fade=0.8)
    E["cheer_big"] = mix(rec("130568", 0.4, 4.5, fade=1.0), rec("221567", 0.3, 4.0, fade=0.8) * 0.5)
    E["aww"] = rec("124996", fade=0.3)
    E["ooh"] = rec("264499", 6.0, 2.2, fade=0.5)
    return True


EFFECTS, VARIANTS = make_effects()
REAL = make_real(EFFECTS, VARIANTS)

# per-effect loudness targets (dBFS RMS) - hits are loud, ambience quieter
TARGET_DB = {"cheer": -20, "cheer_big": -18, "aww": -22, "ooh": -22, "sand": -24, "ballsand": -21, "ui": -26, "ui_ok": -24,
             "jump": -26, "dive": -23, "net": -22, "whistle": -19, "whistle_long": -19, "beep": -22, "beep_go": -21,
             "step": -30, "charge": -23, "charge_full": -22, "fire": -17, "replay": -22, "set": -18, "tip": -27,
             "meme_boom": -15, "meme_horn": -21, "meme_sad": -21, "meme_scratch": -21, "meme_ding": -22}


def master(name, y):
    y = y.astype(np.float32)
    y, idx = librosa.effects.trim(y, top_db=48)
    onsets = librosa.onset.onset_detect(y=y, sr=SR, units="time", backtrack=True)
    onset = float(onsets[0]) if len(onsets) else 0.0
    rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=512)[0]
    loud = float(np.percentile(rms, 90)) + 1e-9  # loudness of the body, not the silent tail
    target = 10 ** (TARGET_DB.get(name, -16) / 20)
    y = y * (target / loud)
    peak = float(np.max(np.abs(y)))
    if peak > 2.0:
        print(f"  note: {name} peaks {20 * np.log10(peak):+.1f} dB over full scale before limiting")
    if peak > 0.98:  # soft-limit so nothing clips
        y = np.tanh(y / peak * 1.5) / np.tanh(1.5) * 0.98
    fade = min(len(y), int(0.01 * SR))
    y[-fade:] *= np.linspace(1, 0, fade)
    return y, {"duration": round(len(y) / SR, 4), "onset": round(min(onset, 0.05), 4)}


# ------------------------------------------------------------------ music
def music_loop(bpm=112, bars=16):
    beat = 60 / bpm
    dur = beat * 4 * bars
    n = int(SR * dur)
    out = np.zeros(n)
    # I - V - vi - IV in C major, generic island-pop changes
    prog = [(48, [60, 64, 67]), (43, [59, 62, 67]), (45, [60, 64, 69]), (41, [60, 65, 69])]

    def put(sig, at):
        i = int(at * SR)
        j = min(n, i + len(sig))
        if i < n:
            out[i:j] += sig[: j - i]

    def pluck(midi, d=0.35, bright=1.0):
        f = 440 * 2 ** ((midi - 69) / 12)
        t = t_axis(d)
        s = (np.sin(2 * np.pi * f * t) + 0.5 * bright * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 18)
             + 0.25 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t * 30))
        return s * env(d, 0.002, 0.12, 3)

    def bass(midi, d):
        f = 440 * 2 ** ((midi - 69) / 12)
        t = t_axis(d)
        s = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2 * f * t)
        return lp(s, 900) * np.minimum(1, t / 0.005) * np.exp(-t * 2.5)

    def kick():
        return sine_sweep(0.25, 140, 45) * env(0.25, 0.001, 0.12, 4)

    def shaker():
        return hp(noise(0.08), 5000) * env(0.08, 0.004, 0.03, 4)

    def clap():
        return bp(noise(0.18), 900, 3500) * env(0.18, 0.001, 0.06, 4)

    melody = [72, 74, 76, 79, 76, 74, 72, 69, 71, 72, 74, 76, 74, 72, 71, 67]
    for bar in range(bars):
        root, chord = prog[bar % 4]
        b0 = bar * 4 * beat
        put(bass(root, beat * 1.5) * 0.55, b0)
        put(bass(root + 7, beat * 0.5) * 0.4, b0 + beat * 1.5)
        put(bass(root, beat * 1.0) * 0.5, b0 + beat * 2.5)
        put(bass(root + 12, beat * 0.5) * 0.35, b0 + beat * 3.5)
        for k in range(4):
            put(kick() * 0.7, b0 + k * beat) if k in (0, 2) else put(clap() * 0.35, b0 + k * beat)
            for s in range(2):
                put(shaker() * (0.22 if s else 0.12), b0 + k * beat + s * beat / 2)
        # off-beat marimba chords (skank)
        for k in range(4):
            for m in chord:
                put(pluck(m, 0.3, 0.6) * 0.16, b0 + k * beat + beat / 2)
        if bar >= 4:  # melody enters after the intro
            for k in range(4):
                if (bar + k) % 3 != 2:
                    put(pluck(melody[(bar * 4 + k) % 16], 0.4, 1.0) * 0.22, b0 + k * beat + (beat / 2 if k % 2 else 0))
    out = out / np.max(np.abs(out)) * 0.8
    return out.astype(np.float32), bpm


manifest = {"sampleRate": SR, "effects": {}, "music": {}}
for name, y in EFFECTS.items():
    y2, info = master(name, y)
    wavfile.write(os.path.join(OUT, f"{name}.wav"), SR, (y2 * 32767).astype(np.int16))
    manifest["effects"][name] = info
# variants: re-synthesized takes, nudged apart with librosa's pitch shifter so repeats never sound identical
manifest["variants"] = {}
shifts = [0.0, -0.6, 0.55, -0.3]
for name, takes in VARIANTS.items():
    names = []
    for k, y in enumerate(takes):
        y = y.astype(np.float32)
        if shifts[k % len(shifts)]:
            y = librosa.effects.pitch_shift(y, sr=SR, n_steps=shifts[k % len(shifts)])
        nm = name if k == 0 else f"{name}_{k}"
        y2, info = master(name, y)
        wavfile.write(os.path.join(OUT, f"{nm}.wav"), SR, (y2 * 32767).astype(np.int16))
        manifest["effects"][nm] = info
        names.append(nm)
    manifest["variants"][name] = names
print("effects:", len(manifest["effects"]), "files,", sum(len(v) for v in manifest["variants"].values()), "variant takes")

song, bpm = music_loop()
tempo, beats = librosa.beat.beat_track(y=song, sr=SR, units="time", start_bpm=bpm, tightness=400)
tempo = float(np.atleast_1d(tempo)[0])
wav_path = os.path.join(OUT, "music.wav")
wavfile.write(wav_path, SR, (song * 32767).astype(np.int16))
music_file = "music.wav"
if shutil.which("ffmpeg"):
    mp3 = os.path.join(OUT, "music.mp3")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav_path, "-b:a", "160k", mp3], check=True)
    os.remove(wav_path)
    music_file = "music.mp3"
manifest["music"] = {"file": music_file, "bpm_designed": bpm, "bpm_detected": round(tempo, 2),
                     "duration": round(len(song) / SR, 3), "beats": [round(float(b), 3) for b in beats]}
print(f"music: designed {bpm} bpm, librosa detected {tempo:.1f} bpm, {len(beats)} beats")
# ------------------------------------------------------------------ soundtrack: CC0 songs, streamed as a playlist
MUSIC_SRC = os.path.join(os.path.dirname(SRC), "music")
manifest["playlist"] = []
if os.path.isfile(os.path.join(MUSIC_SRC, "tracks.json")) and shutil.which("ffmpeg"):
    for tr in json.load(open(os.path.join(MUSIC_SRC, "tracks.json"), encoding="utf-8")):
        y, _ = librosa.load(os.path.join(MUSIC_SRC, tr["src"]), sr=SR, mono=False)
        y = np.atleast_2d(y).astype(np.float64)
        mono = y.mean(axis=0)
        mono_t, idx = librosa.effects.trim(mono, top_db=50)
        y = y[:, idx[0]:idx[1]]
        # loudness match: 90th-percentile RMS (the song's body, not its quiet intro) to one level
        rms = librosa.feature.rms(y=y.mean(axis=0), frame_length=4096, hop_length=2048)[0]
        y *= 10 ** (-15 / 20) / (float(np.percentile(rms, 90)) + 1e-9)
        pk = float(np.max(np.abs(y)))
        if pk > 0.97:  # gentle limiter instead of clipping
            y = np.tanh(y / pk * 1.4) / np.tanh(1.4) * 0.97
        n = int(0.02 * SR)
        y[:, :n] *= np.linspace(0, 1, n)
        y[:, -n:] *= np.linspace(1, 0, n)
        tempo, beats = librosa.beat.beat_track(y=y.mean(axis=0).astype(np.float32), sr=SR, units="time")
        tmp = os.path.join(OUT, "_song.wav")
        wavfile.write(tmp, SR, (y.T * 32767).astype(np.int16))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp, "-b:a", "128k", os.path.join(OUT, tr["out"])], check=True)
        os.remove(tmp)
        manifest["playlist"].append({"file": tr["out"], "title": tr["title"], "artist": tr["artist"],
                                     "duration": round(y.shape[1] / SR, 3), "bpm": round(float(np.atleast_1d(tempo)[0]), 1),
                                     "beats": [round(float(b), 3) for b in beats]})
        print(f"song: {tr['title']} - {y.shape[1] / SR:.0f}s, {float(np.atleast_1d(tempo)[0]):.0f} bpm, peak {20 * np.log10(pk):+.1f} dB before limiting")

# ------------------------------------------------------------------ ocean ambience (seamless loop)
def waves(dur=12.0):
    t = t_axis(dur)
    bed = lp(noise(dur), 700) * 0.6 + bp(noise(dur), 900, 3500) * 0.12
    swell = 0.45 + 0.55 * np.sin(2 * np.pi * t / 6.0 - 1.2) ** 4  # two waves per loop, periodic
    wash = bp(noise(dur), 1500, 6000) * np.clip(np.sin(2 * np.pi * t / 6.0 - 0.6), 0, 1) ** 6 * 0.5
    y = bed * swell + wash
    xf = int(SR * 1.0)  # crossfade tail into head so the loop is seamless
    head = y[:xf].copy()
    y[:xf] = head * np.linspace(0, 1, xf) + y[-xf:] * np.linspace(1, 0, xf)
    y = y[:-xf]
    rms = float(np.sqrt(np.mean(y ** 2)))
    return (y / rms * 10 ** (-26 / 20)).astype(np.float32)


wv = waves()
if REAL:  # recorded beach instead of filtered noise
    wv = loopify(rec("530699", fade=0.0), 1.5)
    wv = (wv / float(np.sqrt(np.mean(wv ** 2))) * 10 ** (-26 / 20)).astype(np.float32)
wavfile.write(os.path.join(OUT, "waves.wav"), SR, (np.clip(wv, -1, 1) * 32767).astype(np.int16))
manifest["ambience"] = {"file": "waves.wav", "duration": round(len(wv) / SR, 3)}
print("waves ambience", manifest["ambience"])

# ------------------------------------------------------------------ crowd murmur (seamless loop)
def crowd_bed(dur=11.0):
    t = t_axis(dur)
    y = bp(noise(dur), 200, 1800) * 0.25
    for _ in range(70):  # scattered chatter
        st = rng.uniform(0, dur - 1.2)
        d = rng.uniform(0.4, 1.2)
        v = voice(d, rng.uniform(120, 300), str(rng.choice(list(VOWELS))), 0.0, rng.uniform(-0.15, 0.15), 1.2)
        v *= np.sin(np.pi * t_axis(d) / d)
        i = int(st * SR)
        y[i:i + len(v)] += v * rng.uniform(0.1, 0.35)
    xf = int(SR * 1.0)
    y[:xf] = y[:xf] * np.linspace(0, 1, xf) + y[-xf:] * np.linspace(1, 0, xf)
    y = y[:-xf]
    return (y / float(np.sqrt(np.mean(y ** 2))) * 10 ** (-30 / 20)).astype(np.float32)


cb = crowd_bed()
if REAL:  # a real stadium murmur
    cb = loopify(rec("206003", fade=0.0), 1.5)
    cb = (cb / float(np.sqrt(np.mean(cb ** 2))) * 10 ** (-30 / 20)).astype(np.float32)
wavfile.write(os.path.join(OUT, "crowd_loop.wav"), SR, (np.clip(cb, -1, 1) * 32767).astype(np.int16))
manifest["crowdLoop"] = {"file": "crowd_loop.wav", "duration": round(len(cb) / SR, 3)}

with open(os.path.join(OUT, "manifest.json"), "w") as f:
    json.dump(manifest, f, indent=1)
