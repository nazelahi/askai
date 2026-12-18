# Phase 8 Report

## Design principles

- User control comes first.
- No unrestricted permission level.
- Global Stop always works.
- Background activity is visible and auditable.

## Permission levels

- READ ONLY: inspect permitted information.
- ASSISTED: prepare actions, but approval is required to execute.
- APPROVED AUTOMATION: perform explicitly authorized actions inside defined boundaries.

## Task boundaries

Every background task must define:

- Objective
- Allowed applications
- Allowed resources
- Permitted actions
- Time boundaries
- Execution limits
- Approval requirements
- Cancellation conditions

## Monitoring rules

- Monitor only selected folders, apps, or workflows.
- Do not continuously capture private screens.
- Do not record microphone audio without clear consent.
- Stop monitoring on user request.

## Transparency

Show:

- Current activity
- Reason for activity
- Permissions used
- Completed work
- Items waiting for approval

## Conclusion

No code changes were made in this phase. The report defines a controlled autonomy model for future work.
EOF