"""Optional real local speech test, distinct from deterministic transcript tests."""
import os
import re
import wave
from pathlib import Path

import pytest

from service.speech import transcribe
from service.voice import Command, resolve


@pytest.mark.skipif(not os.getenv("WHISPER_MODEL_DIR"),reason="local speech model required")
def test_synthetic_english_list():
    with wave.open(str(Path(__file__).parent/"fixtures/list-farms-en.wav")) as audio:
        assert (audio.getnchannels(),audio.getsampwidth(),audio.getframerate())==(1,2,16000)
        result=transcribe(audio.readframes(audio.getnframes()))
    assert result["language"]=="en"
    assert re.findall(r"\w+",result["transcript"].casefold())==["list","my","farms"]
    assert resolve(Command(language="en-IN",transcript=result["transcript"]))["action"]=="farm.list"
