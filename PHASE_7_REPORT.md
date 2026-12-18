# Phase 7 Report

## Memory design

Memory should stay local by default.

Suggested categories:

- User preferences
- Frequently used applications
- Common workflows
- Project context
- User-approved facts
- Recent task summaries

## Required operations

- Create
- Retrieve
- Update
- Expire
- Correct
- Delete

## Privacy rules

- Do not store secrets, passwords, tokens, or private field values.
- Require explicit approval before storing personal facts.
- Let users inspect, edit, and delete all memories.
- Send only relevant memories to a provider.
- Keep sensitive memories out of external requests.

## Session continuity

- Store task summaries, not full sensitive transcripts.
- Require confirmation before resuming sensitive actions.
- Clear interrupted task state on Stop.

## Conclusion

No code changes were made in this phase. The report defines a privacy-first memory design for later implementation.
EOF