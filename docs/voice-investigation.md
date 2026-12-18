# Voice feature investigation for AskAI

Date: 2026-12-17. Scope: the 10 voice features listed for investigation.
This is a research note, not a code change. It records what AskAI does
today, what is missing, and the smallest safe next steps for each feature.

## 1. What AskAI does today (voice path)

- The renderer captures microphone audio in 20 ms PCM16 blocks at the
  provider's native rate (`app/audio.js`, `app/bar.js`).
- Blocks go to the main process over the `audio` IPC channel.
- The main process forwards them to the active provider client.
- Provider VAD or server VAD decides when speech starts and ends.
- For local speech, `Speech` starts Whisper during the pause
  (`app/speech.js`).
- The provider asks for a frame and calls `observe()`.
- The provider sends a request to its model or service.
- Tool calls return to `act()` in main.
- Guard validates and performs input.
- Provider sends the next request or completes.

Key facts:

- AskAI has no spoken output (TTS). All replies are text in the bar and
  desktop actions. The renderer captures mic input only.
- Gemini Live is configured with `responseModalities: ["AUDIO"]` but the
  client does not play audio back; it uses the output transcription as text.
- MiniCPM runs in `mode: "full_duplex"` with `use_tts: false` (captions only).
- Interruption is already a first-class concern: `cancel()` increments an
  epoch, resets guard state, restores visibility, notifies renderer.
- Provider interruption behavior still varies by route (known debt).
- VAD is implemented in `app/speech.js` (`isLoud`, loud/quiet counters).
- Language selection exists (`app/languages.js`, `app/i18n.js`).
- No noise suppression, speaker identification, emotion detection,
  STT correction, or AEC is implemented.

## 2. Feature-by-feature assessment

### 2.1 Full-duplex voice conversations

Definition: the user and the agent can speak at the same time, and the agent
can speak its reply aloud while still listening.

Current status: Partial. Realtime providers (OpenAI Realtime, Gemini Live,
OpenRouter router) keep the mic open and stream audio both ways, and the
model can generate audio. But AskAI never plays that audio back, and it
has no echo cancellation, so playing the agent's voice through the speakers
would feed back into the mic. MiniCPM is "full_duplex" but caption-only.

Gaps:

- No TTS playback path in renderer or main.
- No acoustic echo cancellation (AEC). Without AEC, any agent speech played
  on speakers is re-captured by the mic.
- No barge-in-safe playback queue and no "flush queued audio on interrupt".
- Gemini Live audio output is discarded; only the transcription is used.

Relevant approaches:

- Cascaded pipeline: STT -> LLM -> TTS, sentence-by-sentence, with a
  playback tap that feeds AEC as a far-end reference (see VoiceStudio pattern).
- Full-duplex speech-to-speech models (PersonaPlex, Moshi, MiniCPM-o) that
  listen and speak at once and handle backchannels natively.
- OpenAI Realtime / Gemini Live already support audio output; the missing
  piece is playback + AEC + interruption-safe flushing.

Risks:

- Echo and feedback loops if playback is added without AEC.
- Privacy: TTS may send text to a cloud provider; document the destination.
- Approval model: spoken confirmations must never approve an action. Keep
  the existing rule: no timer, model response, or synthetic event approves.

Smallest safe next step:

- Add an opt-in TTS playback path behind a setting, with a playback tap
  used as an AEC reference. Start with a single provider (OpenAI Realtime
  audio output) and a single voice. Do not enable by default.

### 2.2 Natural interruption and barge-in

Definition: the user can cut in while the agent speaks; the agent stops
quickly, drops queued audio, cancels in-flight work, and keeps only the
words actually heard.

Current status: Partial. Local VAD calls `interrupt()` at speech onset for
local providers. OpenAI Realtime detects speech locally and cancels before
the server event (`barged` flag). Gemini direct cancels locally on speech
onset. But there is no TTS playback to stop, no false-interruption
recovery, and no history truncation to "what was heard". Provider behavior
still varies.

Gaps:

- No distinction between a real interruption and a backchannel/cough/noise.
- No resume-after-false-interruption.
- No conversation-history truncation to the portion actually played.
- No adaptive threshold tuning.
- No acoustic backchannel filter.

Relevant approaches:

- LiveKit adaptive interruption handling: an acoustic model tells real
  interruptions from backchannels.
- Twilio Conversation Relay: `interruptible`, `interruptSensitivity`, Flux.
- Pipecat: minimum-word setting, cancel function calls with
  `cancel_on_interruption`, flush queued audio, clear TTS buffers.
- Rule of thumb from Cartesia: people hand the floor over in ~200 ms, so
  overlap beyond that sounds like an argument.

Risks:

- False interruptions from coughs/noise cutting off useful answers.
- Tool calls already sent to external services cannot be undone by muting.
- History mismatch if the agent's record keeps words never heard.

Smallest safe next step:

- Add a minimum-speech-duration / minimum-word gate before treating onset
  as an interruption (client-side, in `isLoud`/Speech path).
- Add a "false interruption" recovery: if no transcript materializes within
  a short window, resume the current turn instead of starting a new one.
- Keep the existing guard: cancellation must not retry clicks or typing.

### 2.3 Background noise suppression

Definition: reduce background noise in the microphone signal before STT or
the model, without harming speech.

Current status: Missing. The renderer uses `getUserMedia` with default
browser constraints. No noise suppression, AEC, or AGC control. `isLoud`
in `app/speech.js` is a simple power threshold, which is sensitive to noise.

Gaps:

- No noise suppression in the audio graph.
- No noise-level detection or user warning.
- `isLoud` power threshold can trigger on noise.
- No AEC reference (needed for full-duplex playback).

Relevant approaches:

- Browser built-in: set `noiseSuppression: true` in getUserMedia constraints
  (free, Chrome/Electron).
- RNNoise compiled to WASM running in an AudioWorklet (small, free).
- DeepFilterNet (heavier, higher quality).
- Krisp SDK (managed, licensed; runs in JS/WASM or native).
- Rule: suppression must sit before encoding, on raw PCM; never on
  already-compressed frames. Avoid double suppression.

Risks:

- CPU cost in the renderer (AudioWorklet is off-main-thread, acceptable).
- Over-suppression can hurt STT accuracy (muffled speech).
- Adding a native dependency (Krisp) touches packaging and security review.

Smallest safe next step:

- First: set explicit getUserMedia constraints
  (`echoCancellation`, `noiseSuppression`, `autoGainControl`) and expose a
  toggle. This is the cheapest, lowest-risk win.
- Second: optional RNNoise WASM AudioWorklet behind a setting, off by
  default, with a benchmark note.

### 2.4 Speaker identification with consent

Definition: tell who is speaking (user vs others) and optionally label known
speakers, only with explicit consent.

Current status: Missing. AskAI assumes a single user per session. No
diarization, no voice profiles, no consent flow for biometric data.

Gaps:

- No speaker diarization.
- No voice enrollment or voiceprint storage.
- No consent dialog or consent record.
- No per-speaker routing (e.g., ignore ambient speech).

Relevant approaches:

- Session-scoped diarization (transient, discarded after the session) vs
  named voiceprint profiles (persisted, biometric special-category data).
- Closed-roster confirmation only: never an open "who is this voice?" search.
- On-device diarization (pyannote, Sortformer, Silero VAD + clustering).
- GDPR Article 9: voice characteristics are special-category data; explicit
  consent required; on-device only; deletable at any time.
- CrispASR pattern: three hard gates before any matching; consent record
  persisted alongside profile; no matching across files without consent.

Risks:

- Biometric data handling is a legal/privacy commitment, not just code.
- Consent must be active (checkbox/button), never a timer or synthetic event.
- Must not send voiceprints or audio to a cloud fallback.
- Scope creep: diarization for a single-user desktop agent is low value.

Smallest safe next step:

- Do not implement named profiles now. If needed, add session-scoped
  diarization (anonymous labels S1/S2) that is discarded at session end,
  behind an explicit opt-in, with no persistence. Document the data flow
  in SECURITY.md before shipping.

### 2.5 Voice activity detection

Definition: decide whether speech is present in an audio frame, and where a
turn starts and ends.

Current status: Implemented (basic). `app/speech.js` has `isLoud` (power
threshold), loud/quiet counters, pause detection (`pauseBlocks`), and
activation after 4 loud blocks. Local Whisper path uses 13 pause blocks.
Server VAD is used by OpenAI Realtime and Gemini Live.

Gaps:

- `isLoud` is a raw power threshold; it cannot tell speech from noise.
- No Silero VAD or WebRTC VAD.
- No adaptive threshold based on ambient noise floor.
- No semantic VAD (turn completion by meaning) for local path.

Relevant approaches:

- Silero VAD (2 MB, on-device, runs in browser/WASM or native).
- WebRTC VAD (classic, lightweight).
- OpenAI Realtime offers `server_vad` and `semantic_vad`.
- Gemini Live uses `automaticActivityDetection` with `silenceDurationMs`.

Risks:

- Replacing `isLoud` changes timing thresholds that tests depend on.
- Any VAD change must keep the pause/early-transcription tests passing.

Smallest safe next step:

- Keep `isLoud` as the fast path. Add an optional Silero VAD behind a
  setting for local speech, and compare false-trigger rates. Update tests
  only with measured data.

### 2.6 Emotion-aware conversational responses

Definition: detect the user's emotional state from speech/text and adapt the
reply's content and tone.

Current status: Missing. No emotion or sentiment detection anywhere. Replies
are neutral and short by instruction.

Gaps:

- No speech-emotion recognition (SER).
- No sentiment analysis on transcript.
- No emotion-conditioned TTS (also blocked by no TTS).
- No affective prompt injection.

Relevant approaches:

- Text sentiment on the transcript (cheap, LLM-based or small classifier).
- Speech emotion recognition from acoustic features (SER models).
- Emotion-aware TTS (ElevenLabs v4 Turbo, cloud TTS with emotion tags).
- Pattern: LLM emits an emotion tag at the start of the reply; TTS applies
  it. Requires TTS first.
- Research shows neutral responses are often preferred; emotion adaptation
  should be opt-in and subtle.

Risks:

- Emotion inference is error-prone and can feel patronizing.
- Sending audio to a cloud SER service is a new data destination.
- Adds latency; the feature note says emotion detection may increase latency.

Smallest safe next step:

- Only after TTS exists: add an opt-in "tone" setting (calm/neutral/direct)
  controlled by the user, not inferred. Treat inferred emotion as a later,
  separate, consent-gated feature.

### 2.7 Context-aware speaking

Definition: adapt how the agent speaks (pace, volume, style, content) to the
situation (ambient noise, time of day, current task, user state).

Current status: Missing. No ambient context sensing, no prosody control, no
TTS to control.

Gaps:

- No ambient audio context (noise level, room).
- No time-of-day or task-state adaptation.
- No prosody/TTS parameter control.
- No context orchestration layer.

Relevant approaches:

- Ambient acoustic context (noise level -> louder/quieter reply).
- Context orchestration middleware (llmovoice pattern): build a bounded
  voice context per turn from user input, history, paralinguistic and
  environmental state; generate runtime directives for delivery.
- Conversational TTS: context encoder improves prosody.

Risks:

- Requires TTS and audio output first.
- Ambient sensing can be privacy-sensitive (room audio).

Smallest safe next step:

- Defer until TTS exists. When added, start with a simple noise-level
  adaptation (ambient dB -> reply volume) using the mic's existing power
  measurement, with a user toggle.

### 2.8 Automatic language detection

Definition: detect the spoken language automatically instead of requiring
the user to pick one.

Current status: Partial. AskAI supports 74 languages in commands and has a
Language menu (Automatic mode switches languages for built-in commands).
Whisper can transcribe many languages. But the provider path does not detect
language from audio; the user selects a language in settings. Local Whisper
language is configured separately.

Gaps:

- No language ID on the audio stream before STT.
- Whisper's own language detection is not used to set the reply language.
- Live providers (Gemini/OpenAI) may auto-detect, but AskAI does not
  read or propagate the detected language.
- No per-utterance language switching in a single session.

Relevant approaches:

- Whisper has built-in language detection (first 30 s).
- Azure Speech / cloud LID: at-start vs continuous.
- Soniox: token-level language ID with sentence-level coherence.
- MMS: 4000+ languages LID.

Risks:

- LID adds initial latency (Azure note: higher initial latency).
- Wrong detection leads to wrong-language replies.
- Must not override an explicit user choice.

Smallest safe next step:

- For local Whisper: call Whisper's language detection on the first clip and
  use it to set the STT language for that turn, while keeping the user's
  manual choice as override. Show the detected language in the bar.

### 2.9 Speech-to-text correction

Definition: fix STT errors (misheard words, punctuation, numbers) before
the transcript reaches the model or commands.

Current status: Missing. The transcript goes straight to command matching
and the model. No post-processing. There is `noTranscript` handling for
blank Whisper output.

Gaps:

- No replacement dictionary (product names, user names).
- No punctuation restoration.
- No number normalization ("five two nine" -> "529").
- No LLM-based correction pass.
- No feedback loop to learn corrections.

Relevant approaches:

- Simplest: a user-editable replacement dictionary applied as word-boundary
  replacements (AudioCodes pattern). Low risk, high value for proper nouns.
- OpenAI Whisper processing guide: punctuation, number normalization.
- LLM-based correction on the full transcript (Enhanced Rentals pattern):
  send transcript to LLM with a strict "fix STT artifacts only" prompt.
- Agentic ASR: targeted correction of only the erroneous spans, not a
  full rewrite, to avoid introducing new errors.

Risks:

- Over-correction can change meaning (Agentic ASR warns about this).
- LLM correction adds latency and a network call.
- Correction must not silently change a command the user did not say.

Smallest safe next step:

- Add an opt-in replacement dictionary in settings (JSON map of wrong ->
  right), applied before command matching and before sending to the model.
  Store it locally. Show "transcript after correction" in logs when changed.
  This mirrors the existing preferences pattern and needs no new dependency.

### 2.10 Low-latency streaming responses

Definition: stream partial results (transcript, model reply, audio) so the
user sees/hears progress with minimal delay.

Current status: Partial. Early Whisper transcription during pause exists
(`startPartial`, `pending`). Partial transcript preview in the bar exists.
Model text streams (`response.output_text.delta` for OpenAI Realtime;
`delta` for Gemini). But TTS streaming is absent (no TTS). Latency
benchmarks exist (`docs/latency.md`, `npm run test:scroll`).

Gaps:

- No sentence-level TTS streaming (blocked by no TTS).
- No audio streaming to the user at all.
- Early transcription only covers the local Whisper path.
- No speculative model request during speech for cloud providers (by
  design: "No speculative request" for remote audio providers).
- No time-to-first-audio metric.

Relevant approaches:

- Sentence chunking: buffer text deltas into complete sentences (min ~20
  chars), synthesize and play each as it completes.
- Providers with chunked PCM API (OpenAI, ElevenLabs) stream raw audio for
  the lowest time-to-first-word.
- Hermes pattern: feed reply text live into a per-reply speech WebSocket so
  speech overlaps generation, one socket and one audio clock per reply.
- vLLM-Omni / Qwen3-Omni: duplex sessions over one WebSocket.

Risks:

- Streaming TTS multiplies network connections and cost.
- Partial transcripts shown to the user can be wrong; must be clearly
  provisional (already handled by `partial` -> `""` on failure).

Smallest safe next step:

- Add a time-to-first-action metric to the existing benchmark harness (it
  already measures end-of-speech to first changed pixels). Track it in
  `docs/benchmarks/`. No code change to the runtime needed for this.

## 3. Cross-cutting concerns

- Consent: speaker ID and emotion detection need explicit, active consent
  records. No timer or model response may approve.
- Data destinations: every new provider (TTS, SER, noise suppression
  service) must be documented in SECURITY.md before use. Never silently
  switch providers or fall back to cloud.
- Isolation: keep sandboxing and context isolation. Secrets stay in main.
  Narrow IPC channels only.
- Performance: renderer audio graph must stay off the main thread
  (AudioWorklet). Main process must not block on audio.
- Tests: use fake drivers and synthetic inputs. No real mic, TTS, or
  provider calls in CI. Live tests stay opt-in.
- Provider parity: interruption and VAD behavior varies by route; any
  new feature must be tested on at least two providers.

## 4. Suggested priority order

1. Noise suppression (getUserMedia constraints) - low risk, clear benefit.
2. STT correction (replacement dictionary) - low risk, high value for names.
3. Automatic language detection (Whisper LID, local only) - medium risk.
4. Barge-in improvements (min duration, false-interruption recovery) - medium.
5. VAD upgrade (optional Silero) - medium, needs benchmarks.
6. TTS playback + AEC - high effort, unlocks 2.1, 2.6, 2.7, 2.10 fully.
7. Low-latency streaming metrics - low effort, do alongside TTS.
8. Context-aware speaking - depends on TTS.
9. Emotion-aware responses - depends on TTS; keep opt-in and subtle.
10. Speaker identification - last; legal/consent-heavy; low value for a
    single-user desktop agent.

## 5. What I could not verify

- I did not run the app or any provider. All status claims come from reading
  the source and the feature inventory.
- I did not measure latency, CPU, or memory. The benchmark numbers in
  docs/latency.md are the maintainer's, not re-run here.
- I did not check whether Electron's getUserMedia default constraints
  already enable noiseSuppression in this build.
- I did not review third-party licenses for RNNoise/Krisp/DeepFilterNet
  integration.
- Legal review of GDPR Article 9 consent flows is out of scope and should
  be done by the maintainer before any speaker-ID work.
