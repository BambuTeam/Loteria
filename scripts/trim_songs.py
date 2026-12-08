#!/usr/bin/env python3
"""
Automatic Vocal Onset Detector, 15s Clipper & Web Audio Optimizer
for Grupo Tritech "Adivina la Canción" (GUESS_SONG).

- Scans `audio/canciones` (fallback `public/audio/canciones`) for 1.mp3..12.mp3
- Analyzes the first 60s of each track with a 300-3400 Hz human-voice bandpass
  filter, computing 0.25s RMS energy envelope and spectral flux
- Finds the first sustained vocal onset (>= 1.5s above 72nd percentile within 2s..55s),
  backs off 0.35s for a natural first syllable, trims exactly 15.0s
- Applies EBU R128 loudness normalization (loudnorm=I=-14:TP=-1.5:LRA=11),
  0.35s fade-in and 1.2s fade-out, and exports 44.1 kHz / 96 kbps MP3s to
  `public/canciones-audio/1.mp3` .. `12.mp3`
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
CANDIDATE_SOURCE_DIRS = [
    ROOT / "audio" / "canciones",
    ROOT / "public" / "audio" / "canciones",
]
OUTPUT_DIR = ROOT / "public" / "canciones-audio"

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
ANALYSIS_SECONDS = 60.0
WINDOW_SEC = 0.25
SEARCH_MIN_SEC = 2.0
SEARCH_MAX_SEC = 55.0
SUSTAIN_SEC = 1.5
BACKOFF_SEC = 0.35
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


def resolve_source_dir() -> Path:
    for candidate in CANDIDATE_SOURCE_DIRS:
        if candidate.is_dir() and any(candidate.glob("*.mp3")):
            return candidate
    raise FileNotFoundError(
        "No se encontraron archivos .mp3 en audio/canciones ni en public/audio/canciones."
    )


def decode_mono_pcm(
    ffmpeg_exe: str, input_path: Path, max_seconds: float
) -> np.ndarray:
    """Decode up to `max_seconds` of audio to mono float32 PCM at SAMPLE_RATE."""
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
    samples = np.frombuffer(proc.stdout, dtype=np.float32)
    return samples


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
    Detect the first sustained vocal onset in [2.0s, 55.0s]:
    1. 4th-order Butterworth bandpass filter (300 Hz - 3400 Hz) targeting human voice.
    2. Compute 0.25s window RMS energy and positive vocal-band spectral flux.
    3. Combine normalized vocal RMS (75%) + spectral flux (25%) while enforcing
       that vocal-band RMS exceeds the 72nd percentile of the search window
       sustained for at least 1.5s (6 consecutive 0.25s windows).
    4. Back off 0.35s before the detected point for a natural first syllable.
    """
    if len(samples) < int(SAMPLE_RATE * 4):
        return 0.0

    # Bandpass filter focused on human voice formants (300 Hz - 3400 Hz)
    sos = butter(
        4, [300.0, 3400.0], btype="bandpass", fs=SAMPLE_RATE, output="sos"
    )
    vocal_signal = sosfiltfilt(sos, samples).astype(np.float32)

    win_samples = int(SAMPLE_RATE * WINDOW_SEC)
    n_windows = len(vocal_signal) // win_samples
    if n_windows < 12:
        return 0.0

    trimmed = vocal_signal[: n_windows * win_samples].reshape(
        n_windows, win_samples
    )
    rms = np.sqrt(np.mean(trimmed**2, axis=1) + 1e-12)

    # Vocal-band spectral flux on 0.25s frames
    freqs, _, Zxx = stft(
        vocal_signal[: n_windows * win_samples],
        fs=SAMPLE_RATE,
        nperseg=win_samples,
        noverlap=0,
        boundary=None,
    )
    vocal_mask = (freqs >= 300.0) & (freqs <= 3400.0)
    mag = np.abs(Zxx[vocal_mask, :n_windows])
    diff = np.diff(mag, axis=1, prepend=mag[:, :1])
    flux = np.mean(np.maximum(diff, 0.0), axis=0)
    if len(flux) < n_windows:
        flux = np.pad(flux, (0, n_windows - len(flux)))
    flux = flux[:n_windows]

    # Define valid search bounds [2.0s, min(55.0s, total_duration - clip)]
    max_start_allowed = max(SEARCH_MIN_SEC, total_duration - CLIP_DURATION_SEC)
    search_end_sec = min(SEARCH_MAX_SEC, max_start_allowed)

    min_idx = int(SEARCH_MIN_SEC / WINDOW_SEC)
    max_idx = min(n_windows - 1, int(search_end_sec / WINDOW_SEC))
    if max_idx <= min_idx + 6:
        return 0.0

    segment_rms = rms[min_idx : max_idx + 1]
    segment_flux = flux[min_idx : max_idx + 1]

    # Smooth lightly across 2 windows (0.5s) to ignore tiny single-frame transients
    rms_p72 = float(np.percentile(segment_rms, 72))
    flux_p50 = float(np.percentile(segment_flux, 50))

    sustain_windows = max(1, int(round(SUSTAIN_SEC / WINDOW_SEC)))  # 6 windows = 1.5s

    detected_idx: int | None = None

    # Primary pass: sustained >= 1.5s above 72nd percentile of vocal-band RMS
    # with vocal spectral activity present
    for i in range(min_idx, max_idx - sustain_windows + 2):
        window_rms = rms[i : i + sustain_windows]
        window_flux = flux[i : i + sustain_windows]
        if np.all(window_rms >= rms_p72) and np.mean(window_flux) >= flux_p50 * 0.6:
            detected_idx = i
            break

    # Fallback pass 1: allow at most 1 brief breath dip inside the 1.5s vocal phrase
    if detected_idx is None:
        for i in range(min_idx, max_idx - sustain_windows + 2):
            window_rms = rms[i : i + sustain_windows]
            above_count = int(np.sum(window_rms >= rms_p72))
            if above_count >= sustain_windows - 1 and float(np.mean(window_rms)) >= rms_p72:
                detected_idx = i
                break

    # Fallback pass 2: highest combined vocal RMS + spectral flux window
    if detected_idx is None:
        rms_norm = segment_rms / (np.max(segment_rms) + 1e-12)
        flux_norm = segment_flux / (np.max(segment_flux) + 1e-12)
        score = 0.75 * rms_norm + 0.25 * flux_norm
        detected_idx = min_idx + int(np.argmax(score))

    detected_sec = detected_idx * WINDOW_SEC
    start_sec = max(0.0, detected_sec - BACKOFF_SEC)
    # Ensure we still have a full 15s clip available
    start_sec = min(start_sec, max(0.0, total_duration - CLIP_DURATION_SEC))
    return round(start_sec, 2)


def trim_and_master_mp3(
    ffmpeg_exe: str, input_path: Path, output_path: Path, start_sec: float
) -> None:
    """Trim 15.0s from start_sec, apply loudnorm + fades, export 44.1kHz 96kbps MP3."""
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
        str(output_path),
    ]
    subprocess.run(cmd, check=True)


def main() -> int:
    ffmpeg_exe = find_ffmpeg()
    ffprobe_exe = find_ffprobe(ffmpeg_exe)
    source_dir = resolve_source_dir()
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    print(f"Origen detectado : {source_dir}")
    print(f"Destino optimizado: {OUTPUT_DIR}")
    print()

    rows: list[tuple[str, str, str, float, float, float]] = []
    total_kb = 0.0

    for song_id, title, artist in SONG_CATALOG:
        src_file = source_dir / f"{song_id}.mp3"
        if not src_file.exists():
            print(f"[AVISO] Falta {src_file.name} ({title} - {artist})", file=sys.stderr)
            continue

        total_dur = get_audio_duration(ffprobe_exe, src_file)
        samples = decode_mono_pcm(ffmpeg_exe, src_file, ANALYSIS_SECONDS)
        start_sec = detect_vocal_onset(samples, total_dur)

        out_file = OUTPUT_DIR / f"{song_id}.mp3"
        trim_and_master_mp3(ffmpeg_exe, src_file, out_file, start_sec)

        out_dur = get_audio_duration(ffprobe_exe, out_file)
        size_kb = out_file.stat().st_size / 1024.0
        total_kb += size_kb

        rows.append(
            (
                f"{song_id}.mp3",
                src_file.name,
                f"{title} ({artist})",
                start_sec,
                out_dur,
                size_kb,
            )
        )

    header = (
        f"{'Salida':<8} | {'Original':<8} | {'Canción':<46} | "
        f"{'Inicio (s)':>10} | {'Dur. (s)':>8} | {'Peso (KB)':>9}"
    )
    print(header)
    print("-" * len(header))
    for out_name, orig_name, label, start_sec, dur, kb in rows:
        print(
            f"{out_name:<8} | {orig_name:<8} | {label:<46} | "
            f"{start_sec:>10.2f} | {dur:>8.2f} | {kb:>9.1f}"
        )
    print("-" * len(header))
    print(
        f"Total procesadas: {len(rows)}/12 | "
        f"Peso total: {total_kb / 1024.0:.2f} MB ({total_kb:.1f} KB)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
