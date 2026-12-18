# Phase 4 Report

## Improvements made in prior phases

- OpenAI Realtime cancels a pending turn at local speech onset.
- Gemini direct sessions now cancel locally on speech onset.
- Server duplicate speech events reuse the same generation.
- Main `cancel()` restores parked bar visibility.
- Local Whisper early transcription and partial previews remain in place.

## Existing voice support

- Microphone capture in 20 ms PCM blocks.
- Local VAD and Whisper transcription.
- OpenAI Realtime.
- Gemini Live direct and via OpenRouter.
- ChatGPT/Codex subscription voice.
- OpenAI-compatible chat completions voice.
- Local vision and MiniCPM live voice.
- Multilingual settings.

## Full-duplex status

- OpenAI Realtime supports listening while speaking and interruption.
- Gemini Live supports interruption where the provider allows it.
- Other providers are request/response based and do not claim full-duplex.

## Safety

- Voice commands still go through `validate()` and the guard.
- Approval defaults remain unchanged.
- Stop cancels pending work and restores state.

## Remaining risks

- Live provider behavior was not tested with real microphones.
- Turn-taking thresholds are test-sensitive and need careful changes.
- Non-live providers have higher latency.
- Language detection and noise handling need real-world testing.

## Tests to add later

- Provider interruption tests for each route.
- End-to-end voice turn tests with synthetic audio.
- Multilingual recognition tests with consent.

## Conclusion

The interruption path is more reliable. Further voice latency work should be small and measured.
EOF