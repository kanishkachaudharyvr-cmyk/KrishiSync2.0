"""Optional operator-provisioned local speech model. Input is bounded mono PCM16."""
import os
from functools import lru_cache
from threading import BoundedSemaphore
from pathlib import Path

from fastapi import HTTPException

capacity=BoundedSemaphore(1)


@lru_cache(maxsize=1)
def local_model(path):
    if not path or not Path(path).is_dir():
        raise HTTPException(503,"Local speech model unavailable. Use text or browser recognition.")
    try:
        from faster_whisper import WhisperModel
        return WhisperModel(path,device="cpu",compute_type="int8",local_files_only=True)
    except (ImportError,RuntimeError,ValueError,OSError):
        raise HTTPException(503,"Local speech provider could not load its configured model") from None


def transcribe(pcm):
    if len(pcm)%2 or not 3200<=len(pcm)<=640000:
        raise HTTPException(422,"Expected 0.1 to 20 seconds of mono PCM16 at 16 kHz")
    if not capacity.acquire(blocking=False):
        raise HTTPException(429,"Speech provider busy")
    try:
        model=local_model(os.getenv("WHISPER_MODEL_DIR",""))
        import numpy as np
        samples=np.frombuffer(pcm,dtype="<i2").astype(np.float32)/32768
        segments,info=model.transcribe(samples,beam_size=1,condition_on_previous_text=False)
        transcript=" ".join(segment.text.strip() for segment in segments).strip()
        return {"transcript":transcript,"language":info.language,"language_probability":info.language_probability}
    finally:
        capacity.release()
