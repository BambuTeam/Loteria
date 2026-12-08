#!/usr/bin/env python3
"""
18-Second Chorus / Title-Hook Clipper for Grupo Tritech "Adivina la Canción".

Reads intact original MP3s from `_backup_canciones_orig/`, fine-tunes the start
timestamp within [-0.5s, +1.5s] around each song's editable `CHORUS_START_SEC`
target to snap cleanly to the nearest vocal/energy attack (never mid-word),
encodes 18.0s stereo 128 kbps MP3s into `public/audio/canciones/1..12.mp3`,
and verifies audible amplitude on all 12 outputs via FFmpeg `volumedetect`.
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

# Editable target timestamps (seconds) pointing to each song's chorus / title phrase
CHORUS_START_SEC: dict[int, float] = {
    1: 18.0,  # Last Christmas — "Last Christmas, I gave you my heart..."
    2: 22.0,  # Los Peces en el Río — "Pero mira cómo beben los peces en el río..."
    3: 14.0,  # Mi Burrito Sabanero — "Con mi burrito sabanero voy camino de Belén..."
    4: 16.0,  # El Año Viejo — "Yo no olvido al año viejo..."
    5: 24.0,  # Santa Claus Llegó a la Ciudad — "Santa Claus llegó a la ciudad..."
    6: 12.0,  # Campana sobre Campana — "Campana sobre campana, y sobre campana una..."
    7: 20.0,  # El Tamborilero — "El camino que lleva a Belén... ropopompón"
    8: 10.0,  # Noche de Paz — "Noche de paz, noche de amor..."
    9: 8.0,   # Feliz Navidad — "Feliz Navidad, feliz Navidad..."
    10: 46.0, # Un Año Más — "Y en el reloj de antaño... un año más"
    11: 18.0, # Blanca Navidad — "Oh, blanca Navidad, sueño..."
    12: 34.0, # Ven a Mi Casa Esta Navidad — "Tú que estás lejos... ven a mi casa esta Navidad"
}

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
CLIP_DURATION_SEC = 18.0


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


def get_duration(ffprobe_exe: str | None, audio_path: Path) -> float:
    if not ffprobe_exe:
        return 180.0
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
        return 180.0


def fine_tune_chorus_start(
    ffmpeg_exe: str,
    src_file: Path,
    target_sec: float,
    total_duration: float,
) -> float:
    """
    Fine-tunes `target_sec` within [-0.5s, +1.5s] by finding the clearest
    vocal/energy attack peak (50ms RMS derivative) and backing off 0.15s
    so the clip begins right before the phrase onset rather than mid-word.
    """
    max_start = max(0.0, total_duration - CLIP_DURATION_SEC)
    clamped_target = min(max(0.0, target_sec), max_start)

    win_lo = max(0.0, clamped_target - 0.5)
    win_hi = min(max_start, clamped_target + 1.5)
    if win_hi <= win_lo + 0.15:
        return round(clamped_target, 2)

    slice_start = max(0.0, win_lo - 0.25)
    slice_dur = (win_hi - slice_start) + 0.5

    cmd = [
        ffmpeg_exe,
        "-v",
        "error",
        "-ss",
        f"{slice_start:.3f}",
        "-t",
        f"{slice_dur:.3f}",
        "-i",
        str(src_file),
        "-f",
        "s16le",
        "-ac",
        "1",
        "-ar",
        str(SAMPLE_RATE),
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, check=True)
    samples = np.frombuffer(proc.stdout, dtype=np.int16).astype(np.float32)

    frame_sec = 0.05  # 50 ms resolution
    frame_samples = int(SAMPLE_RATE * frame_sec)
    n_frames = len(samples) // frame_samples
    if n_frames < 8:
        return round(clamped_target, 2)

    frames = samples[: n_frames * frame_samples].reshape(n_frames, frame_samples)
    rms = np.sqrt(np.mean(frames**2, axis=1) + 1e-12)
    onset = np.maximum(np.diff(rms, prepend=rms[0]), 0.0)

    # Restrict peak search strictly to [win_lo, win_hi]
    i_lo = max(0, int(round((win_lo - slice_start) / frame_sec)))
    i_hi = min(n_frames - 1, int(round((win_hi - slice_start) / frame_sec)))
    if i_hi <= i_lo:
        return round(clamped_target, 2)

    # Prefer strong attack onset weighted gently toward target_sec
    indices = np.arange(i_lo, i_hi + 1)
    times = slice_start + indices * frame_sec
    onset_seg = onset[i_lo : i_hi + 1]
    rms_seg = rms[i_lo : i_hi + 1]

    onset_norm = onset_seg / (float(np.max(onset_seg)) + 1e-12)
    rms_norm = rms_seg / (float(np.max(rms_seg)) + 1e-12)
    proximity = 1.0 - 0.25 * np.abs(times - clamped_target) / 1.5
    score = (0.65 * onset_norm + 0.35 * rms_norm) * np.clip(proximity, 0.7, 1.0)

    best_idx = int(np.argmax(score))
    attack_sec = float(times[best_idx])
    adjusted = max(0.0, min(max_start, attack_sec - 0.15))
    return round(adjusted, 2)


def run_volumedetect(
    ffmpeg_exe: str, audio_path: Path
) -> tuple[float | None, float | None]:
    res = subprocess.run(
        [
            ffmpeg_exe,
            "-i",
            str(audio_path),
            "-af",
            "volumedetect",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
    )
    text = res.stderr + "\n" + res.stdout
    m_mean = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", text)
    m_max = re.search(r"max_volume:\s*([-\d.]+)\s*dB", text)
    return (
        float(m_mean.group(1)) if m_mean else None,
        float(m_max.group(1)) if m_max else None,
    )


def main() -> int:
    ffmpeg_exe = find_ffmpeg()
    ffprobe_exe = find_ffprobe(ffmpeg_exe)

    if not BACKUP_DIR.is_dir():
        raise FileNotFoundError(
            f"No existe la carpeta de respaldos originales: {BACKUP_DIR}"
        )

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Origen intacto : {BACKUP_DIR}")
    print(f"Salida coros   : {OUTPUT_DIR}\n")

    rows: list[tuple[int, str, float, float, float, float, float, float]] = []
    total_kb = 0.0
    failures: list[int] = []

    for song_id, title, artist in SONG_CATALOG:
        src_file = BACKUP_DIR / f"{song_id}.mp3"
        out_file = OUTPUT_DIR / f"{song_id}.mp3"
        if not src_file.exists():
            print(f"[ERROR] Falta {src_file}", file=sys.stderr)
            failures.append(song_id)
            continue

        total_dur = get_duration(ffprobe_exe, src_file)
        target_sec = CHORUS_START_SEC[song_id]
        adjusted_sec = fine_tune_chorus_start(
            ffmpeg_exe, src_file, target_sec, total_dur
        )

        # Proven FFmpeg command: -ss BEFORE -i resets PTS to 0.0s for clean fades
        cmd = [
            ffmpeg_exe,
            "-y",
            "-v",
            "error",
            "-ss",
            f"{adjusted_sec:.2f}",
            "-t",
            "18",
            "-i",
            str(src_file),
            "-vn",
            "-af",
            "afade=t=in:st=0:d=0.35,afade=t=out:st=16.5:d=1.5,volume=1.5",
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
        out_dur = get_duration(ffprobe_exe, out_file)
        kb = out_file.stat().st_size / 1024.0
        total_kb += kb

        if mean_db is None or max_db is None or mean_db < -35.0 or max_db < -12.0:
            failures.append(song_id)

        rows.append(
            (
                song_id,
                f"{title} ({artist})",
                target_sec,
                adjusted_sec,
                out_dur,
                mean_db if mean_db is not None else -99.0,
                max_db if max_db is not None else -99.0,
                kb,
            )
        )

    header = (
        f"{'#':<3} | {'Canción':<46} | {'Obj.':>5} | {'Ajust.':>6} | "
        f"{'Dur.':>6} | {'Mean dB':>7} | {'Max dB':>6} | {'KB':>7}"
    )
    print(header)
    print("-" * len(header))
    for song_id, label, target_sec, adj_sec, dur, mean_db, max_db, kb in rows:
        print(
            f"{song_id:<3} | {label:<46} | {target_sec:>4.0f}s | {adj_sec:>5.2f}s | "
            f"{dur:>5.2f}s | {mean_db:>7.1f} | {max_db:>6.1f} | {kb:>7.1f}"
        )
    print("-" * len(header))
    print(
        f"Total procesadas: {len(rows)}/12 | "
        f"Peso total: {total_kb / 1024.0:.2f} MB ({total_kb:.1f} KB)"
    )

    if failures:
        print(f"[ERROR] Pistas con volumen bajo o fallidas: {failures}", file=sys.stderr)
        return 1

    print("OK: Los 12 coros (18.0s) tienen amplitud audible verificada por volumedetect.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
