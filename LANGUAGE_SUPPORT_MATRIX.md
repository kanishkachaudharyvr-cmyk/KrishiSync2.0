# Language & Voice Capability Matrix

This matrix describes only **verified** capabilities in the active KrishiSync 2.0 application (`src/components/voice-assistant.tsx` + `api/ai_engine.py`).

| Language | UI Labels (`src/lib/languages.ts`) | Text Command NLP (`parse_multilingual_intent`) | Browser Mic STT (No server key) | Server STT/TTS (`SARVAM_API_KEY` required) | Field Audio Accuracy Verified? |
|---|---|---|---|---|---|
| **English (`en`)** | Full UI chrome (`uiDict.en`) | Supported (Gemini 2.5 Flash or regex/synonym fallback) | Web Speech API (`en-IN`, browser-dependent) | Sarvam `saaras:v3` / `bulbul:v2` when key set | Pending field speaker test |
| **Hindi (`hi`)** | Hero, nav, voice widget localized | Supported (`बेचना`, `टमाटर`, `प्याज`, `भाव`, `मंडी`, `मौसम`) | Web Speech API (`hi-IN`, browser-dependent) | Sarvam `saaras:v3` / `bulbul:v2` when key set | Pending 20-utterance field eval |
| **Marathi (`mr`)** | Hero, nav, voice widget localized | Supported (`कांदा`, `टोमॅटो`, `विक्री`, `भाव`, `दर`, `पाऊस`) | Web Speech API (`mr-IN`, browser-dependent) | Sarvam `saaras:v3` / `bulbul:v2` when key set | Pending 20-utterance field eval |
| **Gujarati (`gu`)** | Hero, nav, voice widget localized | Partial keyword rules (`ડુંગળી`, `ટામેટા`, `બટાકા`, `હવામાન`) | Web Speech API (`gu-IN`, browser-dependent) | Sarvam `saaras:v3` / `bulbul:v2` when key set | Not yet field tested |
| **All other Indian languages** | Unsupported | Unsupported | Unsupported | Unsupported in current UI | Unsupported |

### Verification Policy
- Text-command intent routing across EN/HI/MR/GU is tested programmatically via `scripts/eval_ai_suite.py` and `tests/test_api.py`.
- Audio WER and end-to-end spoken task completion across **20+ real field utterances (5+ speakers)** will only be claimed once recorded and logged in `GRADER_EVAL.md`.
