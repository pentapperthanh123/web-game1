"""Measures the drink-bar music files so the catalog timing matches the audio.

Dance tracks (default): tempo (beat-time regression), the beat grid phase at the catalog tempo you pass, the
first beat and the file length -> `bpm`, `musicStartSec`, `loopStartSec` / `loopEndSec` in danceCatalog.ts.
Stings (--stingers): file length and the strongest onset ("hit") -> `durationMs` / `hitMs` in giftStingers.ts.

Usage (from the repo root, needs librosa):
  PYTHONUTF8=1 python -I apps/drink-bar/scripts/analyze-audio.py
  PYTHONUTF8=1 python -I apps/drink-bar/scripts/analyze-audio.py --bpm heart_sway=144 --bpm lang_la=130.09
  PYTHONUTF8=1 python -I apps/drink-bar/scripts/analyze-audio.py --stingers

Machine estimates can be off by double / half tempo: confirm by ear with a click track before editing.
"""

import argparse
import glob
import os

import librosa
import numpy as np

AUDIO_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shared", "audio")
SAMPLE_RATE = 44100
HOP = 128
# Share of the loudest impact that counts as the sting's hit.
STRONG_HIT_SHARE = 0.5


def load(path):
    y, sr = librosa.load(path, sr=SAMPLE_RATE, mono=True)
    return y, sr


def beat_times(y, sr):
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=HOP)
    _, beats = librosa.beat.beat_track(onset_envelope=onset_env, sr=sr, hop_length=HOP, units="time", tightness=400)
    return beats


def analyze_dance(path, bpm_override):
    y, sr = load(path)
    beats = beat_times(y, sr)
    if len(beats) < 4:
        return f"{os.path.basename(path)}: too few beats"
    idx = np.arange(len(beats))
    slope, _ = np.polyfit(idx, beats, 1)
    fit_bpm = 60 / slope
    bpm = bpm_override or fit_bpm
    period = 60 / bpm
    phase = (np.angle(np.mean(np.exp(2j * np.pi * beats / period))) / (2 * np.pi) * period) % period
    first = phase + max(0, round((beats[0] - phase) / period)) * period
    duration = len(y) / sr
    return (
        f"{os.path.basename(path)}: fitBPM={fit_bpm:.2f} usingBPM={bpm:.2f} gridPhase={phase:.3f}s "
        f"firstBeat={first:.3f}s duration={duration:.3f}s beatsInFile={duration / period:.2f}"
    )


def analyze_stinger(path):
    y, sr = load(path)
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=HOP)
    # Onset strength alone favors the first note after silence; weight it by loudness so the hit wins
    rms = librosa.feature.rms(y=y, hop_length=HOP)[0][: len(onset_env)]
    weighted = onset_env[: len(rms)] * (rms / (rms.max() or 1)) ** 2
    # The hit is the first strong impact (later climaxes such as a final chord can be louder)
    first_strong = int(np.argmax(weighted >= STRONG_HIT_SHARE * weighted.max()))
    hit_sec = librosa.frames_to_time(first_strong, sr=sr, hop_length=HOP)
    peak_sec = librosa.frames_to_time(int(np.argmax(weighted)), sr=sr, hop_length=HOP)
    return (
        f"{os.path.basename(path)}: durationMs={round(len(y) / sr * 1000)} hitMs={round(hit_sec * 1000)} "
        f"(loudest impact at {round(peak_sec * 1000)} ms)"
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--stingers", action="store_true", help="measure stinger-*.mp3 instead of dance-*.mp3")
    parser.add_argument("--bpm", action="append", default=[], help="style=bpm: grid phase at this tempo")
    args = parser.parse_args()

    if args.stingers:
        for path in sorted(glob.glob(os.path.join(AUDIO_DIR, "stinger-*.mp3"))):
            print(analyze_stinger(path))
        return

    overrides = dict(item.split("=", 1) for item in args.bpm)
    for path in sorted(glob.glob(os.path.join(AUDIO_DIR, "dance-*.mp3"))):
        style = os.path.basename(path)[len("dance-"):-len(".mp3")]
        override = float(overrides[style]) if style in overrides else None
        print(analyze_dance(path, override))


if __name__ == "__main__":
    main()
