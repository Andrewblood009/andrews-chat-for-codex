import asyncio
import os
from functools import lru_cache
from pathlib import Path
from threading import Lock

from aiohttp import web

MODEL = Path(__file__).resolve().parent / "speech-model"
RATE = 16000
MAX_BYTES = 2 * RATE * 181
lock = Lock()
LANGUAGES = {'de', 'en', 'es', 'fr', 'pt', 'zh', 'ja', 'hi', 'id', 'ru'}


@lru_cache(maxsize=1)
def model():
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["HF_HOME"] = str(MODEL.parent / ".tmp" / "hf")
    from faster_whisper import WhisperModel

    return WhisperModel(str(MODEL), device="cpu", compute_type="int8",
                        cpu_threads=4, local_files_only=True)


def recognize(data, language='de'):
    import numpy as np

    if not RATE <= len(data) <= MAX_BYTES or len(data) % 2:
        raise ValueError("Bitte mindestens eine halbe Sekunde sprechen.")
    samples = np.frombuffer(data, dtype="<i2").astype(np.float32) / 32768
    if np.max(np.abs(samples)) < .002:
        raise ValueError("Kein Mikrofonsignal. Bitte prüfe dein Eingabegerät.")
    with lock:
        segments, _ = model().transcribe(
            samples, language=language, beam_size=5, vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 650, "speech_pad_ms": 350},
            condition_on_previous_text=False, temperature=0,
            hotwords="Codex, OpenAI, Python, Windows, PowerShell, GitHub, JavaScript")
        text = " ".join(s.text.strip() for s in segments if s.text.strip())
    if not text:
        raise ValueError("Keine Sprache erkannt. Bitte näher am Mikrofon sprechen.")
    return text


async def dictate(request):
    if request.headers.get("Origin") != f"http://{request.host}":
        raise web.HTTPForbidden()
    if request.content_type != "application/octet-stream":
        raise web.HTTPUnsupportedMediaType()
    if not (MODEL / "model.bin").is_file():
        return web.json_response({"error": "Bitte zuerst install-voice.bat ausführen."}, status=503)
    data = await request.read()
    try:
        language = request.query.get('lang', 'de')
        if language not in LANGUAGES:
            language = 'de'
        text = await asyncio.to_thread(recognize, data, language)
    except ValueError as exc:
        return web.json_response({"error": str(exc)}, status=422)
    except Exception as exc:
        print("Spracherkennung:", exc, flush=True)
        return web.json_response({"error": "Sprachmodell konnte nicht geladen werden. "
                                   "Bitte Installation prüfen."}, status=503)
    return web.json_response({"text": text})
