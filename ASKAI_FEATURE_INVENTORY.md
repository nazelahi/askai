# AskAI Feature Inventory

This inventory traces features to implementation files. Status values:

- Implemented: working code path exists and is exercised by tests or smoke checks.
- Partial: code exists but has limits, platform gaps, or incomplete coverage.
- At risk: works in common cases but has known reliability or privacy concerns.
- Missing: not implemented.

## 1. Application shell

| Feature | Status | Files |
| --- | --- | --- |
| Electron main process | Implemented | `app/main.js` |
| Compact command bar | Implemented | `app/bar.js`, `app/bar.html`, `app/style.css` |
| Tray icon and animation | Implemented | `app/main.js`, `assets/` |
| Overlay and marks | Implemented | `app/overlay.js`, `app/overlay.html`, `app/label.js`, `app/label.css` |
| HUD and core-only modes | Implemented | `app/bar.js`, `app/main.js` |
| Settings dialog | Implemented | `app/bar.js`, `app/main.js` |
| Visibility parking and restore | Implemented | `app/visibility.js`, `app/main.js` |
| Quit and shutdown | Implemented | `app/main.js` |

## 2. Voice and speech

| Feature | Status | Files |
| --- | --- | --- |
| Microphone capture | Implemented | `app/bar.js`, `app/audio.js`, `app/main.js` |
| 20 ms PCM blocks | Implemented | `app/bar.js`, `app/speech.js` |
| Voice activity detection | Implemented | `app/speech.js` |
| Local Whisper transcription | Implemented | `app/speech.js`, `app/local-services.js` |
| Early transcription during pause | Implemented | `app/speech.js` |
| Partial transcript preview | Implemented | `app/speech.js`, `app/bar.js` |
| Speech cancellation | Implemented | `app/speech.js`, provider clients |
| Auto listening on launch | Implemented | `app/main.js`, `app/bar.js` |
| Voice stop on microphone failure | Implemented | `app/bar.js`, `app/main.js` |

## 3. AI providers

| Feature | Status | Files |
| --- | --- | --- |
| OpenAI Realtime | Implemented | `app/realtime.js` |
| Gemini Live direct | Implemented | `app/gemini.js`, `app/gemini-wire.js` |
| Gemini Live via OpenRouter | Implemented | `app/gemini.js`, `app/gemini-wire.js` |
| ChatGPT/Codex subscription | Implemented | `app/codex.js` |
| OpenAI-compatible chat completions | Implemented | `app/chat-completions.js` |
| Vercel AI Gateway | Implemented | `app/vercel.js` |
| DeepSeek | Implemented | `app/deepseek.js` |
| OpenRouter API | Implemented | `app/openrouter.js` |
| TrustedRouter | Implemented | `app/trustedrouter.js` |
| Custom gateway | Implemented | `app/vercel.js`, `app/gateway-url.js` |
| Local Ollama | Implemented | `app/local-vision.js` |
| MonstarX Studio | Implemented | `app/local-vision.js` |
| MiniCPM Live | Implemented | `app/minicpm.js` |

## 4. Screen capture and vision

| Feature | Status | Files |
| --- | --- | --- |
| Primary screen capture | Implemented | `app/main.js`, renderer `app/bar.js` |
| GNOME portal capture | Implemented | `app/gnome.js`, `app/main.js` |
| Hyprland capture | Partial | `app/linux.js`, `app/main.js` |
| Wayland local-only capture | Partial | `app/wayland.js`, `app/main.js` |
| Crop and record | Implemented | `app/main.js`, `app/bar.js` |
| Screenshot deduplication within a turn | Implemented | `app/frames.js`, provider clients |
| Background frame backoff | Implemented | `app/gemini.js`, `app/realtime.js` |
| Control map from accessibility APIs | Implemented | `app/controls/map.js`, `app/controls/platform.js` |
| OCR label matching | Implemented | `app/pointing.js`, `app/controls/guard.js` |

## 5. Desktop automation

| Feature | Status | Files |
| --- | --- | --- |
| Validate action batches | Implemented | `app/commands.js` |
| Click, double click, right click | Implemented | `app/main.js`, `app/controls/guard.js` |
| Move pointer | Implemented | `app/main.js` |
| Scroll | Implemented | `app/main.js` |
| Type text | Implemented | `app/main.js`, `app/input-guard.js` |
| Press keys | Implemented | `app/main.js` |
| Open apps | Implemented | `app/main.js`, `app/commands.js` |
| Copy screen region | Implemented | `app/main.js` |
| Record screen | Implemented | `app/main.js` |
| Draw labels, boxes, lines | Implemented | `app/main.js`, `app/overlay.js` |
| Numbered navigation | Implemented | `app/controls/numbers.js` |
| Target recheck and takeover | Implemented | `app/controls/guard.js`, `app/main.js` |
| Approval review | Implemented | `app/controls/review.js`, `app/controls/guard.js` |

## 6. Workflows

| Feature | Status | Files |
| --- | --- | --- |
| Save workflow | Implemented | `app/workflows.js` |
| Replay workflow | Implemented | `app/workflows.js`, `app/main.js` |
| Parameterized workflow input | Implemented | `app/workflows.js` |
| Focus and target protection during replay | Implemented | `app/workflows.js`, `app/controls/guard.js` |
| Workflow deletion | Implemented | `app/workflows.js` |

## 7. Permissions and security

| Feature | Status | Files |
| --- | --- | --- |
| Microphone permission | Implemented | `app/permissions.js`, `app/main.js` |
| Accessibility/input permission | Implemented | `app/permissions.js`, `app/main.js` |
| Screen capture permission | Implemented | `app/permissions.js`, `app/main.js` |
| GNOME portal restore token | Implemented | `app/gnome.js` |
| Credential encryption | Implemented | `app/providers.js`, `app/main.js` |
| Environment key handling | Implemented | `app/providers.js`, `app/main.js` |
| Approval defaults | Implemented | `app/controls/guard.js`, `app/providers.js` |

## 8. Settings and configuration

| Feature | Status | Files |
| --- | --- | --- |
| Provider selection | Implemented | `app/providers.js`, `app/main.js` |
| Model selection | Implemented | `app/providers.js`, `app/main.js` |
| Language selection | Implemented | `app/languages.js`, `app/i18n.js` |
| Preferences text | Implemented | `app/main.js`, `app/providers.js` |
| Display mode | Implemented | `app/main.js`, `app/bar.js` |
| Pointer tolerance | Implemented | `app/main.js`, `app/input-guard.js` |
| Review mode | Implemented | `app/providers.js`, `app/controls/guard.js` |
| Share controls toggle | Implemented | `app/providers.js`, `app/controls/guard.js` |
| Auto listen | Implemented | `app/main.js`, `app/bar.js` |
| Start at login | Implemented | `app/login.js` |

## 9. Updates and packaging

| Feature | Status | Files |
| --- | --- | --- |
| GitHub update checks | Implemented | `app/updates.js` |
| Packaged file verification | Implemented | `scripts/verify-package.js`, `scripts/verify-sources.js` |
| macOS packaging | Implemented | `package.json` |
| Windows packaging | Implemented | `package.json` |
| Linux packaging | Implemented | `package.json` |

## 10. Tests

| Test area | Status | Files |
| --- | --- | --- |
| Provider tests | Implemented | `test/realtime.test.js`, `test/gemini.test.js`, `test/subscription.test.js` |
| Local voice tests | Implemented | `test/early-transcription.test.js` |
| Frame tests | Implemented | `test/frames.test.js` |
| Guard tests | Implemented | `test/control-guard.test.js` |
| Smoke tests | Implemented | `scripts/smoke.js`, `scripts/smoke-controls.js` |
| Live provider tests | Partial | `scripts/check-gemini.js`, `scripts/check-local.js`, `scripts/check-chatgpt.js` |

## 11. Known gaps

- Some provider interruption behavior still differs by route.
- Linux desktop automation remains experimental in several compositors.
- Windows launch verification is still open in the roadmap.
- Live provider behavior is not covered by default CI.
- `app/main.js` is too large and mixes responsibilities.
- No single end-to-end test drives a real desktop app through a full voice turn.
EOF