# SPDX-License-Identifier: MIT
# Copyright (c) 2026 agy-powerline contributors

"""Synthesizes the launch Short's sound effects (no samples, no paid service).

Run from the repository root:  python3 videos/launch-short/sfx/make-sfx.py
Writes typing-*.mp3, enter.mp3, reveal.mp3 and chime.mp3 next to this script
(44.1 kHz mono). Deterministic: the same seed gives the same files.
"""

import os
import subprocess
import sys
import wave

import numpy as np

RATE = 44100
OUT = os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(7)


def t(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def one_pole_lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / RATE)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def bandpass(x, lo, hi):
    return one_pole_lowpass(x, hi) - one_pole_lowpass(x, lo)


def key_click(strength=1.0, thock_hz=170.0):
    """One soft mechanical key: a bright tick and a short low thock."""
    n = t(0.06)
    tick = bandpass(rng.standard_normal(n.size), 1800, 6500) * np.exp(-n / 0.004)
    thock = np.sin(2 * np.pi * thock_hz * n) * np.exp(-n / 0.012)
    release = np.zeros_like(n)
    r0 = int(0.028 * RATE)
    rn = n[: n.size - r0]
    release[r0:] = bandpass(rng.standard_normal(rn.size), 2500, 7000) * np.exp(-rn / 0.003) * 0.35
    return strength * (0.9 * tick + 0.5 * thock + release)


def place(buf, clip, at):
    i = int(at * RATE)
    j = min(buf.size, i + clip.size)
    buf[i:j] += clip[: j - i]


def typing(seconds, chars):
    buf = np.zeros(int((seconds + 0.08) * RATE))
    step = seconds / chars
    for k in range(chars):
        at = k * step + rng.uniform(-0.18, 0.18) * step
        place(buf, key_click(rng.uniform(0.55, 1.0), rng.uniform(150, 200)), max(0.0, at))
    return buf


def enter():
    buf = np.zeros(int(0.4 * RATE))
    place(buf, key_click(1.25, 120.0), 0.0)
    n = t(0.12)
    place(buf, np.sin(2 * np.pi * 95 * n) * np.exp(-n / 0.03) * 0.35, 0.002)
    return buf


def reveal():
    """A soft airy whoosh that opens and closes."""
    n = t(0.8)
    noise = rng.standard_normal(n.size)
    env = np.sin(np.pi * np.clip(n / 0.8, 0, 1)) ** 2
    lo = one_pole_lowpass(noise, 900)
    hi = one_pole_lowpass(noise, 3200)
    mix = (n / 0.8)
    sweep = lo * (1 - mix) + hi * mix * 0.6
    return sweep * env * 0.9


def chime():
    """A warm two-note bell, gentle attack, long tail."""
    out = np.zeros(int(1.6 * RATE))
    for start, f0, amp in ((0.0, 659.25, 0.55), (0.12, 987.77, 0.45)):
        n = t(1.6 - start)
        attack = np.clip(n / 0.006, 0, 1)
        partials = (
            np.sin(2 * np.pi * f0 * n)
            + 0.35 * np.sin(2 * np.pi * f0 * 2.0 * n) * np.exp(-n / 0.25)
            + 0.12 * np.sin(2 * np.pi * f0 * 2.76 * n) * np.exp(-n / 0.12)
        )
        place(out, amp * attack * partials * np.exp(-n / 0.45), start)
    return out


def room_tone(seconds, fade_in_s=1.5, fade_out_s=2.5):
    """A barely-there air bed (soft noise and a low hum), so cuts never drop to dead silence.
    Two halves overlap by 0.5 s (a sound effect lasts 30 s at most)."""
    n = t(seconds)
    noise = one_pole_lowpass(one_pole_lowpass(rng.standard_normal(n.size), 500), 900)
    hum = 0.35 * np.sin(2 * np.pi * 55 * n) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.07 * n))
    x = noise / np.max(np.abs(noise)) + hum
    fade_in = np.clip(n / fade_in_s, 0, 1)
    fade_out = np.clip((seconds - n) / fade_out_s, 0, 1)
    return x * fade_in * fade_out


def write(name, x, peak_db=-6.0):
    x = x / (np.max(np.abs(x)) or 1) * 10 ** (peak_db / 20)
    fade = int(0.01 * RATE)
    x[-fade:] *= np.linspace(1, 0, fade)
    wav = os.path.join(OUT, f"{name}.wav")
    with wave.open(wav, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((x * 32767).astype("<i2").tobytes())
    mp3 = os.path.join(OUT, f"{name}.mp3")
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", wav, "-b:a", "160k", mp3],
        check=True,
    )
    os.remove(wav)
    print(f"{name}.mp3  {x.size / RATE:.2f} s")


if __name__ == "__main__":
    # Keystrokes match what each scene types: chars over the seconds before Enter.
    write("typing-render", typing(2.0, 31))  # npx agy-powerline render --demo
    write("typing-usage", typing(1.2, 26))  # npx agy-powerline usage 7d
    write("typing-editor", typing(1.1, 17))  # npx agy-powerline
    write("enter", enter())
    write("reveal", reveal(), -9.0)
    write("chime", chime(), -7.0)
    write("room-tone-a", room_tone(17.5, 1.5, 0.5), -20.0)
    write("room-tone-b", room_tone(17.5, 0.5, 2.5), -20.0)
    sys.exit(0)
