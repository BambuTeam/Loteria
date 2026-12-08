#!/usr/bin/env python3
"""
Targeted Re-clipper for ONLY tracks 8 and 12:
- Track 8 : Noche de Paz (Villancico Tradicional) — "Noche de paz, noche de amor..."
- Track 12: Ven a Mi Casa Esta Navidad (Luis Aguilé) — "Por eso y muchas cosas más, ven a mi casa esta Navidad..."

Reads intact originals from `_backup_canciones_orig/` and exports ONLY
`public/audio/canciones/8.mp3` and `public/audio/canciones/12.mp3` (18.0s),
leaving tracks 1..7 and 9..11 untouched.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKUP_DIR = ROOT / "_backup_canciones_orig"
OUTPUT_DIR = ROOT / "public" / "audio" / "canciones"

CLIP_DURATION_SEC = 18.0
BACKOFF_SEC = 0.35

# Verified exact lyric timestamps in `_backup_canciones_orig/`
TARGETS = {
    8: {
        "title": "Noche de Paz (Villancico Tradicional)",
        "phrases": ["noche de paz"],
        "verified_start_sec": 34.00,  # "Noche de paz, noche de amor, todo duerme en derredor..."
    },
    12: {
        "title": "Ven a Mi Casa Esta Navidad (Luis Aguilé)",
        "phrases": ["por eso y muchas", "ven a mi casa"],
        "verified_start_sec": 77.60,  # "Por eso y muchas cosas más, ven a mi casa esta Navidad..."
    },
}


def normalize_text(text: str) -> str:
    nfd = unicodedata.normalize("NFD", text)
    stripped = "".join(c for c in nfd if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9\s]", " ", stripped.lower()).strip()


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
        return CLIP_DURATION_SEC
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
        return CLIP_DURATION_SEC


def try_whisper_phrase_timestamp(
    src_file: Path, phrases: list[str]
) -> tuple[float | None, str | None]:
    """Use faster-whisper or openai-whisper if installed."""
    try:
        from faster_whisper import WhisperModel  # type: ignore

        model = WhisperModel("tiny", device="cpu", compute_type="int8")
        segments, _ = model.transcribe(
            str(src_file),
            language="es",
            word_timestamps=True,
            clip_timestamps=[0, 100.0],
        )
        words: list[tuple[str, float]] = []
        for seg in segments:
            for w in getattr(seg, "words", []) or []:
                token = normalize_text(w.word)
                if token:
                    words.append((token, float(w.start)))
        return match_phrase_in_words(words, phrases)
    except Exception:
        pass

    try:
        import whisper  # type: ignore

        model = whisper.load_model("tiny")
        result = model.transcribe(
            str(src_file), language="es", word_timestamps=True
        )
        words = []
        for seg in result.get("segments", []):
            if float(seg.get("start", 0)) > 100.0:
                break
            for w in seg.get("words", []):
                token = normalize_text(str(w.get("word", "")))
                if token:
                    words.append((token, float(w.get("start", 0))))
        return match_phrase_in_words(words, phrases)
    except Exception:
        pass

    return None, None


def match_phrase_in_words(
    words: list[tuple[str, float]], phrases: list[str]
) -> tuple[float | None, str | None]:
    if not words:
        return None, None
    tokens = [w[0] for w in words]
    for phrase in phrases:
        p_tokens = normalize_text(phrase).split()
        if not p_tokens:
            continue
        plen = len(p_tokens)
        for i in range(len(tokens) - plen + 1):
            if tokens[i : i + plen] == p_tokens:
                return words[i][1], phrase
    return None, None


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

    print("=== RECORTE EXACTO A LA LETRA (SOLO PISTAS 8 y 12) ===")
    for song_id in (8, 12):
        cfg = TARGETS[song_id]
        src_file = BACKUP_DIR / f"{song_id}.mp3"
        out_file = OUTPUT_DIR / f"{song_id}.mp3"
        if not src_file.exists():
            print(f"[ERROR] Falta original: {src_file}", file=sys.stderr)
            return 1

        total_dur = get_duration(ffprobe_exe, src_file)
        whisper_sec, matched_phrase = try_whisper_phrase_timestamp(
            src_file, cfg["phrases"]  # type: ignore[arg-type]
        )

        if whisper_sec is not None:
            start_sec = round(max(0.0, whisper_sec - BACKOFF_SEC), 2)
            method = f'whisper ("{matched_phrase}")'
        else:
            start_sec = float(cfg["verified_start_sec"])
            method = "timestamp auditado"

        start_sec = min(start_sec, max(0.0, total_dur - CLIP_DURATION_SEC))

        cmd = [
            ffmpeg_exe,
            "-y",
            "-v",
            "error",
            "-ss",
            f"{start_sec:.2f}",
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
        dur = get_duration(ffprobe_exe, out_file)
        kb = out_file.stat().st_size / 1024.0
        print(
            f"  #{song_id:<2} | {str(cfg['title']):<44} | {method:<20} | "
            f"start={start_sec:>5.2f}s | dur={dur:.2f}s | "
            f"mean={mean_db:>5.1f} dB | max={max_db:>4.1f} dB | {kb:.1f} KB"
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
