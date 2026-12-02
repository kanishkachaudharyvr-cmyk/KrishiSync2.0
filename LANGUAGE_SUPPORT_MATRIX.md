# Capability matrix

| Languages | Recognition | Synthesis | Translation | Interface | Intent | Code mixing | Offline |
|---|---|---|---|---|---|---|---|
| English, Marathi | Browser-dependent, unverified | Matching installed voice, unverified | Unsupported | English shell, partially localized responses | Two command templates, transcript tests | Unsupported | Unsupported |
| Assamese, Bengali, Bodo, Dogri, Gujarati, Hindi, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri, Nepali, Odia, Punjabi, Sanskrit, Santali, Sindhi, Tamil, Telugu, Urdu | Unsupported | Unsupported | Unsupported | Unsupported in active workspace | Unsupported | Unsupported | Unsupported |

No WER, CER, latency or field task-completion measurements are available.

Additional parser rules for crop, expense, timeline, price and simulation are implemented in both command languages. Only farm registration has paired-language automated transcript coverage. No language has verified end-to-end speech coverage.
## Phase 3 capability changes

A local multilingual Whisper tiny model recognized one synthetic English utterance, “List my farms”, as English and recovered all three reference words. Single-utterance WER was zero. This fixture does not establish recognition accuracy for users in the field. Trade action names and forms currently use English. Marathi harvest forecast commands and English equivalents enter the reviewed confirmation path. Hindi and Marathi audio evaluation and end-to-end task completion remain pending.
