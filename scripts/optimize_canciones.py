#!/usr/bin/env python3
"""
Backup, Automatic Vocal Onset Detection & Web Mastering for Grupo Tritech
"Adivina la Canción" (GUESS_SONG).

1. Backs up original MP3 files from `public/audio/canciones/` into
   `_backup_canciones_orig/` (gitignored) before overwriting.
2. Analyzes the first 65 seconds of each track using a 300-3400 Hz human-voice
   bandpass filter, computing 0.25s RMS energy and spectral contrast.
3. Ignores instrumental intros (first 2.5s and low-vocal passages), finds the
   first sustained vocal onset (>= 1.5s above 72nd percentile), backs off 0.40s,
   trims exactly 15.0s, applies EBU R128 loudnorm + fade-in/out, and exports
   44.1 kHz / 96 kbps MP3s (~175 KB each) to `public/audio/canciones/1..12.mp3`.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt, stft

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "public" / "audio" / "canciones"
BACKUP_DIR = ROOT / "_backup_canciones_orig"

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
ANALYSIS_SECONDS = 65.0
WINDOW_SEC = 0.25
SEARCH_MIN_SEC = 2.5
SEARCH_MAX_SEC = 60.0
SUSTAIN_SEC = 1.5
BACKOFF_SEC = 0.40
CLIP_DURATION_SEC = 15.0


def find_ffmpeg() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import imageio_ffmpeg  # type: ignore

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception as exc:
        raise RuntimeError(
            "FFmpeg no encontrado en PATH ni vía imageio-ffmpeg."
        ) from exc


def find_ffprobe(ffmpeg_exe: str) -> str | None:
    found = shutil.which("ffprobe")
    if found:
        return found
    sibling = Path(ffmpeg_exe).with_name(
        "ffprobe.exe" if os.name == "nt" else "ffprobe"
    )
    return str(sibling) if sibling.exists() else None


def decode_mono_pcm(
    ffmpeg_exe: str, input_path: Path, max_seconds: float
) -> np.ndarray:
    cmd = [
        ffmpeg_exe,
        "-v",
        "error",
        "-i",
        str(input_path),
        "-t",
        f"{max_seconds:.2f}",
        "-ac",
        "1",
        "-ar",
        str(SAMPLE_RATE),
        "-f",
        "f32le",
        "pipe:1",
    ]
    proc = subprocess.run(cmd, capture_output=True, check=True)
    return np.frombuffer(proc.stdout, dtype=np.float32)


def get_audio_duration(ffprobe_exe: str | None, audio_path: Path) -> float:
    if not ffprobe_exe:
        return CLIP_DURATION_SEC
    cmd = [
        ffprobe_exe,
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(audio_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    try:
        return float(res.stdout.strip())
    except ValueError:
        return CLIP_DURATION_SEC


def detect_vocal_onset(samples: np.ndarray, total_duration: float) -> float:
    """
    Detect the first sustained vocal onset in [2.5s, 60.0s]:
    - 4th-order Butterworth bandpass (300 Hz - 3400 Hz) for human voice
    - 0.25s window RMS energy + vocal-band spectral contrast (peak vs valley dB)
    - First sustained region (>= 1.5s) where vocal RMS exceeds 72nd percentile
      with harmonic vocal spectral contrast present
    - Back off 0.40s for a clean, natural first syllable
    """
    if len(samples) < int(SAMPLE_RATE * 5):
        return 0.0

    sos = butter(
        4, [300.0, 3400.0], btype="bandpass", fs=SAMPLE_RATE, output="sos"
    )
    vocal_signal = sosfiltfilt(sos, samples).astype(np.float32)

    win_samples = int(SAMPLE_RATE * WINDOW_SEC)
    n_windows = len(vocal_signal) // win_samples
    if n_windows < 14:
        return 0.0

    frames = vocal_signal[: n_windows * win_samples].reshape(
        n_windows, win_samples
    )
    rms = np.sqrt(np.mean(frames**2, axis=1) + 1e-12)

    # Compute vocal-band spectral contrast (90th vs 15th percentile magnitude in dB)
    freqs, _, Zxx = stft(
        vocal_signal[: n_windows * win_samples],
        fs=SAMPLE_RATE,
        nperseg=win_samples,
        noverlap=0,
        boundary=None,
    )
    vocal_mask = (freqs >= 300.0) & (freqs <= 3400.0)
    mag = np.abs(Zxx[vocal_mask, :n_windows]) + 1e-12
    mag_db = 20.0 * np.log10(mag)
    peak_db = np.percentile(mag_db, 90, axis=0)
    valley_db = np.percentile(mag_db, 15, axis=0)
    contrast = peak_db - valley_db
    if len(contrast) < n_windows:
        contrast = np.pad(contrast, (0, n_windows - len(contrast)))
    contrast = contrast[:n_windows]

    max_start_allowed = max(SEARCH_MIN_SEC, total_duration - CLIP_DURATION_SEC)
    search_end_sec = min(SEARCH_MAX_SEC, max_start_allowed)

    min_idx = int(SEARCH_MIN_SEC / WINDOW_SEC)
    max_idx = min(n_windows - 1, int(search_end_sec / WINDOW_SEC))
    if max_idx <= min_idx + 6:
        return 0.0

    segment_rms = rms[min_idx : max_idx + 1]
    segment_contrast = contrast[min_idx : max_idx + 1]

    rms_p72 = float(np.percentile(segment_rms, 72))
    contrast_p40 = float(np.percentile(segment_contrast, 40))

    sustain_windows = max(1, int(round(SUSTAIN_SEC / WINDOW_SEC)))  # 6 x 0.25s = 1.5s

    detected_idx: int | None = None

    # Primary pass: sustained >= 1.5s above 72nd percentile of vocal RMS
    # with clear vocal spectral contrast
    for i in range(min_idx, max_idx - sustain_windows + 2):
        w_rms = rms[i : i + sustain_windows]
        w_contrast = contrast[i : i + sustain_windows]
        if np.all(w_rms >= rms_p72) and float(np.mean(w_contrast)) >= contrast_p40:
            detected_idx = i
            break

    # Fallback pass 1: allow at most 1 brief breath dip within the 1.5s window
    if detected_idx is None:
        for i in range(min_idx, max_idx - sustain_windows + 2):
            w_rms = rms[i : i + sustain_windows]
            above_count = int(np.sum(w_rms >= rms_p72))
            if above_count >= sustain_windows - 1 and float(np.mean(w_rms)) >= rms_p72:
                detected_idx = i
                break

    # Fallback pass 2: highest combined vocal RMS + spectral contrast window
    if detected_idx is None:
        rms_norm = segment_rms / (np.max(segment_rms) + 1e-12)
        c_min = float(np.min(segment_contrast))
        c_span = float(np.max(segment_contrast) - c_min) + 1e-12
        contrast_norm = (segment_contrast - c_min) / c_span
        score = 0.75 * rms_norm + 0.25 * contrast_norm
        detected_idx = min_idx + int(np.argmax(score))

    detected_sec = detected_idx * WINDOW_SEC
    start_sec = max(0.0, detected_sec - BACKOFF_SEC)
    start_sec = min(start_sec, max(0.0, total_duration - CLIP_DURATION_SEC))
    return round(start_sec, 2)


def trim_and_master_mp3(
    ffmpeg_exe: str, input_path: Path, output_path: Path, start_sec: float
) -> None:
    tmp_path = output_path.with_suffix(".tmp.mp3")
    filter_chain = (
        "loudnorm=I=-14:TP=-1.5:LRA=11,"
        "afade=t=in:st=0:d=0.35,"
        "afade=t=out:st=13.8:d=1.2"
    )
    cmd = [
        ffmpeg_exe,
        "-y",
        "-v",
        "error",
        "-i",
        str(input_path),
        "-ss",
        f"{start_sec:.3f}",
        "-t",
        f"{CLIP_DURATION_SEC:.2f}",
        "-af",
        filter_chain,
        "-ar",
        "44100",
        "-ac",
        "2",
        "-b:a",
        "96k",
        "-joint_stereo",
        "1",
        "-map_metadata",
        "-1",
        str(tmp_path),
    ]
    subprocess.run(cmd, check=True)
    tmp_path.replace(output_path)


def main() -> int:
    ffmpeg_exe = find_ffmpeg()
    ffprobe_exe = find_ffprobe(ffmpeg_exe)

    if not AUDIO_DIR.is_dir():
        raise FileNotFoundError(f"No existe la carpeta {AUDIO_DIR}")

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)

    print(f"Carpeta destino : {AUDIO_DIR}")
    print(f"Respaldo orig.  : {BACKUP_DIR}")
    print()

    rows: list[tuple[int, str, float, float, float]] = []
    total_kb = 0.0

    for song_id, title, artist in SONG_CATALOG:
        target_file = AUDIO_DIR / f"{song_id}.mp3"
        backup_file = BACKUP_DIR / f"{song_id}.mp3"

        # Preserve originals in _backup_canciones_orig/ before overwriting
        if not backup_file.exists():
            if not target_file.exists():
                print(
                    f"[AVISO] Falta {target_file.name} ({title} - {artist})",
                    file=sys.stderr,
                )
                continue
            shutil.copy2(target_file, backup_file)

        src_file = backup_file
        total_dur = get_audio_duration(ffprobe_exe, src_file)
        samples = decode_mono_pcm(ffmpeg_exe, src_file, ANALYSIS_SECONDS)
        start_sec = detect_vocal_onset(samples, total_dur)

        trim_and_master_mp3(ffmpeg_exe, src_file, target_file, start_sec)

        out_dur = get_audio_duration(ffprobe_exe, target_file)
        size_kb = target_file.stat().st_size / 1024.0
        total_kb += size_kb

        rows.append((song_id, f"{title} ({artist})", start_sec, out_dur, size_kb))

    header = (
        f"{'#':<3} | {'Canción':<46} | "
        f"{'start_sec (s)':>13} | {'Dur. (s)':>8} | {'Peso (KB)':>9}"
    )
    print(header)
    print("-" * len(header))
    for song_id, label, start_sec, dur, kb in rows:
        print(
            f"{song_id:<3} | {label:<46} | "
            f"{start_sec:>13.2f} | {dur:>8.2f} | {kb:>9.1f}"
        )
    print("-" * len(header))
    print(
        f"Total procesadas: {len(rows)}/12 | "
        f"Peso total: {total_kb / 1024.0:.2f} MB ({total_kb:.1f} KB)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
