# KrishiVoice implementation

The browser requests recognition only on user activation. It displays the transcript for review. Typed input enters the same resolver. Authenticated POST /api/voice/resolve supports two farmer actions. farm.list reads owner-scoped records. farm.create extracts name and district, shows a localized readback and requires a separate confirmation button. The client supplies a UUID for retries, and the server enforces uniqueness per farmer. The resolver accepts a bounded string and matches explicit command forms. It stores no audio. Browser provider audio handling requires separate evaluation. Conversation context, translation, multi-provider routing and signed server-side confirmation challenges are pending.

Additional farmer intents are crop.create_cycle, expense.record, twin.timeline, market.predict_price and twin.run_simulation. The parser extracts ISO dates, whole rupees and kilogram ranges from explicit English and Marathi command forms. Market identifiers must match the imported series. Missing market data produces an explicit unavailable response.
## Phase 3 audio and commerce

LocalSpeech captures bounded microphone PCM on demand and submits it to an authenticated local-model adapter. Browser recognition and text entry remain available. The optional faster-whisper CPU provider detects language and returns a transcript for review. A 1.885-second synthetic English Windows TTS fixture produced the expected command in 3.81 seconds in a cold local CPU run. No recordings are stored by the API. Real microphone-to-execution latency has not been measured.

Commerce uses the same server action registry for permissions, form schemas and action names offered for dictation. Each mutation includes review and confirmation. Current interaction is guided form filling. Multilingual free-form negotiation, natural follow-up context and spoken confirmation evaluation remain pending. BHASHINI and IndicConformer have not been integrated.
