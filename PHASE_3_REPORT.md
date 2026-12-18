# Phase 3 Report

## Existing screen intelligence

AskAI already uses a hybrid perception stack:

- Accessibility control maps on macOS, Windows, and Linux.
- OCR label matching for visible text.
- AI vision on screenshots.
- Screenshot hashing to avoid repeated model requests.
- Guard checks before input.
- Control identity and target verification during workflows.

## Current capabilities

- Identify clickable controls from accessibility APIs.
- Match OCR labels to one unambiguous target.
- Detect unchanged screenshots within a turn.
- Back off background capture when the screen is still.
- Verify targets before clicks and during workflow replay.
- Request approval when confidence is low.

## Recommended upgrades for later phases

- Add richer role coverage only where platform APIs provide safe names.
- Add explicit dialog and tab context to model hints.
- Add confidence scores to OCR and control matches.
- Add visual change detection between frames before expensive model calls.
- Keep local processing first and avoid continuous vision model use.

## Risks

- Accessibility data can be incomplete or stale.
- OCR can misread labels.
- Screenshots may contain sensitive information.
- Continuous capture increases CPU and privacy exposure.

## Tests to add later

- OCR confidence regression tests.
- Control map stability tests.
- Frame change detection tests.
- Target verification tests for moved controls.

## Conclusion

No code changes were made in this phase. The existing screen intelligence pipeline remains in place and is documented as the base for future upgrades.
EOF