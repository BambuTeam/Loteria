#!/usr/bin/env python3
"""
Direct, Audible-Verified 15s MP3 Clipper for Grupo Tritech "Adivina la Canción".

1. Reads the 12 intact original MP3s from `_backup_canciones_orig/`.
2. Decodes mono 22050 Hz s16le PCM directly via FFmpeg and computes per-second
   RMS energy in NumPy (no complex bandpass/loudnorm filters).
3. Finds the first second between 4s and 45s where RMS > 65% of the song's
   average RMS.
4. Trims 15.0s using `-ss <start_sec> -t 15` BEFORE `-i` (resetting PTS to 0.0s
   so fades never silence the clip), exports 44.1 kHz / 128 kbps stereo MP3.
5. Verifies `mean_volume` and `max_volume` on every single output with FFmpeg
   `volumedetect` so zero silent files can ever be produced.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
BACKUP_DIR = ROOT / "_backup_canciones_orig"
OUTPUT_DIR = ROOT / "public" / "audio" / "canciones"

SONG_CATALOG: list[tuple[int, str, str]] = [
    (1, "Last Christmas", "Wham!"),
    (2, "Los Peces en el Río", "Villancico Tradicional"),
    (3, "Mi Burrito Sabanero", "Hugo Blanco / Juanes"),
    (4, "El Año Viejo", "Tony Camargo"),
    (5, "Santa Claus Llegó a la Ciudad", "Luis Miguel"),
    (6, "Campana sobre Campana", "Villancico Tradicional"),
    (7, "El Tamborilero", "Raphael"),
    (8, "Noche de Paz", "Villancico Tradicional"),
    (9, "Feliz Navidad", "José Feliciano"),
    (10, "Un Año Más", "Mecano"),
    (11, "Blanca Navidad", "Luis Miguel"),
    (12, "Ven a Mi Casa Esta Navidad", "Luis Aguilé"),
]

SAMPLE_RATE = 22050
CLIP_DURATION_SEC = 15
SEARCH_MIN_SEC = 4
SEARCH_MAX_SEC = 45


def find_ffmpeg() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    raise RuntimeError("FFmpeg no encontrado en PATH.")


def find_ffprobe(ffmpeg_exe: str) -> str | None:
    found = shutil.which("ffprobe")
    if found:
        return found
    sibling = Path(ffmpeg_exe).with_name(
        "ffprobe.exe" if os.name == "nt" else "ffprobe"
    )
    return str(sibling) if sibling.exists() else None


def decode_s16le_mono(ffmpeg_exe: str, input_path: Path) -> np.ndarray:
    cmd = [
        ffmpeg_exe,
        "-v",
        "error",
        "-i",
        str(input_path),
        "-f",
        "s16le",
        "-ac",
        "1",
        "-ar",
        str(SAMPLE_RATE),
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, check=True)
    return np.frombuffer(proc.stdout, dtype=np.int16).astype(np.float32)


def detect_start_second(samples: np.ndarray) -> int:
    total_sec = len(samples) // SAMPLE_RATE
    if total_sec <= CLIP_DURATION_SEC + 1:
        return 0

    usable = samples[: total_sec * SAMPLE_RATE].reshape(total_sec, SAMPLE_RATE)
    per_sec_rms = np.sqrt(np.mean(usable**2, axis=1) + 1e-12)
    avg_rms = float(np.mean(per_sec_rms))
    threshold = 0.65 * avg_rms

    hi = min(SEARCH_MAX_SEC, max(SEARCH_MIN_SEC, total_sec - CLIP_DURATION_SEC))
    for sec in range(SEARCH_MIN_SEC, hi + 1):
        if per_sec_rms[sec] > threshold:
            return sec

    # Safe fallback: loudest second in [SEARCH_MIN_SEC, hi]
    if hi >= SEARCH_MIN_SEC:
        return SEARCH_MIN_SEC + int(
            np.argmax(per_sec_rms[SEARCH_MIN_SEC : hi + 1])
        )
    return 0


def run_volumedetect(
    ffmpeg_exe: str, audio_path: Path
) -> tuple[float | None, float | None]:
    cmd = [
        ffmpeg_exe,
        "-i",
        str(audio_path),
        "-af",
        "volumedetect",
        "-f",
        "null",
        "-",
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    text = res.stderr + "\n" + res.stdout
    m_mean = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", text)
    m_max = re.search(r"max_volume:\s*([-\d.]+)\s*dB", text)
    mean_db = float(m_mean.group(1)) if m_mean else None
    max_db = float(m_max.group(1)) if m_max else None
    return mean_db, max_db


def get_duration(ffprobe_exe: str | None, audio_path: Path) -> float:
    if not ffprobe_exe:
        return float(CLIP_DURATION_SEC)
    res = subprocess.run(
        [
            ffprobe_exe,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(audio_path),
        ],
        capture_output=True,
        text=True,
    )
    try:
        return float(res.stdout.strip())
    except ValueError:
        return float(CLIP_DURATION_SEC)


def main() -> int:
    ffmpeg_exe = find_ffmpeg()
    ffprobe_exe = find_ffprobe(ffmpeg_exe)

    if not BACKUP_DIR.is_dir():
        raise FileNotFoundError(
            f"No existe la carpeta de respaldos originales: {BACKUP_DIR}"
        )

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Origen intacto : {BACKUP_DIR}")
    print(f"Salida MP3     : {OUTPUT_DIR}\n")

    rows: list[tuple[int, str, int, float, float, float, float]] = []
    total_kb = 0.0
    silent_failures: list[int] = []

    for song_id, title, artist in SONG_CATALOG:
        src_file = BACKUP_DIR / f"{song_id}.mp3"
        out_file = OUTPUT_DIR / f"{song_id}.mp3"

        if not src_file.exists():
            print(f"[ERROR] Falta original: {src_file}", file=sys.stderr)
            silent_failures.append(song_id)
            continue

        samples = decode_s16le_mono(ffmpeg_exe, src_file)
        start_sec = detect_start_second(samples)

        # Direct, proven FFmpeg command with -ss BEFORE -i so PTS resets to 0.0s
        cmd = [
            ffmpeg_exe,
            "-y",
            "-v",
            "error",
            "-ss",
            str(start_sec),
            "-t",
            str(CLIP_DURATION_SEC),
            "-i",
            str(src_file),
            "-vn",
            "-af",
            "afade=t=in:st=0:d=0.3,afade=t=out:st=13.8:d=1.2,volume=1.5",
            "-acodec",
            "libmp3lame",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-b:a",
            "128k",
            str(out_file),
        ]
        subprocess.run(cmd, check=True)

        mean_db, max_db = run_volumedetect(ffmpeg_exe, out_file)
        dur = get_duration(ffprobe_exe, out_file)
        kb = out_file.stat().st_size / 1024.0
        total_kb += kb

        if mean_db is None or max_db is None or mean_db < -35.0 or max_db < -12.0:
            silent_failures.append(song_id)

        rows.append(
            (
                song_id,
                f"{title} ({artist})",
                start_sec,
                dur,
                mean_db if mean_db is not None else -99.0,
                max_db if max_db is not None else -99.0,
                kb,
            )
        )

    header = (
        f"{'#':<3} | {'Canción':<46} | {'Inicio':>6} | {'Dur.':>6} | "
        f"{'Mean dB':>8} | {'Max dB':>7} | {'KB':>7}"
    )
    print(header)
    print("-" * len(header))
    for song_id, label, start_sec, dur, mean_db, max_db, kb in rows:
        print(
            f"{song_id:<3} | {label:<46} | {start_sec:>5}s | {dur:>5.2f}s | "
            f"{mean_db:>7.1f} | {max_db:>6.1f} | {kb:>7.1f}"
        )
    print("-" * len(header))
    print(
        f"Total verificadas: {len(rows)}/12 | "
        f"Peso total: {total_kb / 1024.0:.2f} MB ({total_kb:.1f} KB)"
    )

    if silent_failures:
        print(
            f"[ERROR] Pistas con volumen bajo o fallidas: {silent_failures}",
            file=sys.stderr,
        )
        return 1

    print("OK: Las 12 pistas tienen amplitud audible verificada por volumedetect.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
