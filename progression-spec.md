Version 1.0 \| Single-page browser game \| localStorage only

# 1. Design objectives

Progression rewards accurate diagnosis, safe remediation, experience across distinct identity faults, independence from hints and understanding root causes. Keep shift score separate from professional competence. No XP currency, skill trees, accounts or daily login requirements.

# 2. Ranks and promotion

- Tier 1: Identity Support Analyst. Starting rank; first-line investigation and triage.

- Tier 2: Identity Support Engineer. Resolve five distinct difficulty-1 faults and master three at difficulty 1.

- Tier 3: Senior Identity Engineer. Resolve eight distinct difficulty-2 faults and master five at difficulty 2.

- Top rank: Identity Incident Lead. Resolve all 28 distinct faults, master six difficulty-3 faults and at least one fault in every family.

Resolved means selecting the correct fix, regardless of hints, mistakes or time. Mastered means selecting the correct fix first, using no more than one hint and answering the postmortem correctly in the same attempt. Mastery is independent of time. Use pack to count distinct faults, separately by difficulty. Check promotions at shift end; require previous rank, never demote, and allow replay for mastery.

# 3. Ticket unlocking

Tier 1: difficulty 1 only (11 tickets in the previous spec). Tier 2: difficulties 1 and 2 (40 tickets). Tier 3 and Incident Lead: all 56 tickets. Filter individual tickets, not packs, because variants can have different difficulties.

- Retain shifts of 3, 5 or all tickets. Rename all to Full unlocked queue.

- For short shifts, prioritise unresolved faults at the highest unlocked difficulty, prefer unseen tickets, avoid duplicate packs and randomise ties.

- Display locked ticket counts and next promotion requirements.

# 4. Weak spots and fault families

Map each pack to one family by underlying cause, not affected application. The following is the family mapping proposed in the previous response; verify it against tickets.json before implementation.

SAML: T-011 to T-012, T-021 to T-022

OIDC & API tokens: T-007 to T-008, T-035 to T-036, T-051 to T-052

LDAP & directory services: T-005 to T-006

RADIUS: T-015 to T-016, T-023 to T-024

MFA & account security: T-013 to T-014, T-029 to T-030, T-037 to T-038

Browser & sessions: T-001 to T-002, T-003 to T-004, T-009 to T-010, T-017 to T-018

Reverse proxy: T-027 to T-028, T-031 to T-032, T-033 to T-034, T-041 to T-042, T-043 to T-044, T-045 to T-046, T-049 to T-050

Egress proxy: T-019 to T-020, T-047 to T-048, T-053 to T-054, T-055 to T-056

Mutual TLS: T-025 to T-026, T-039 to T-040

Weakness points per completed attempt: hints 1/2/3/4 cost 1/2/3/4 points respectively; partial fix +1, wrong +2, collateral +3, trap +4, unresolved +4. Count each hint once and each non-correct fix selection. Average the last five completed attempts per family. Fewer than two attempts: Insufficient evidence; below 1: Strong; 1 to below 3: Developing; 3 or above: Needs practice. Recommend the highest-scoring eligible family needing practice. Optional Refresher shift starts up to three unlocked tickets in that family and counts towards progression.

# 5. Night shift atmosphere

- Shift briefing: randomly select a fixed message before the first ticket. Show fictional 22:00, rank, open tickets and shift number.

- Shift report: fictional 06:00 handover, score, grade, resolved count, within-SLA count, hints, unsafe fixes, new masteries, supervisor notes and promotion progress.

- Promotion notification: one-off personnel update showing new rank and number of newly unlocked tickets. No animations, sound or artificial waits.

# 6. Scoring changes

Keep the 1,000 base for correct resolution; reduce maximum time bonus from 300 to 150; retain hint costs 50/150/300/600; set partial/wrong/collateral/trap penalties to 50/150/300/500; increase correct postmortem bonus to 200. This rewards safe engineering and understanding over speed.

- Time bonus = floor(150 × max(0, 1 - elapsedSeconds / slaSeconds)), calculated at correct resolution. No time bonus after collateral or trap fixes.

- Clamp ticket score to zero minimum. Continue after SLA breach. Maximum ticket score is 1,350.

- Grade by percentage of maximum possible shift score: A ≥85%, B ≥70%, C ≥50%, D otherwise. Cap grade at B following any collateral or trap fix.

- Keep legacy best scores separately; track new best scores by shift length. Retain existing SLAs.

# 7. Persistence and implementation

Use localStorage key oncall.progress.v1. Store version, highest rank, shiftsCompleted, ticketStats (attempts, resolution and mastery by ID), familyHistory (last five weakness values), bestScores and lastShift. Derive pack counts from ticket statistics. Save immediately after each completed ticket and postmortem; promote at shift end. On abandonment retain completed tickets but discard unfinished ticket. Initialise fresh state if missing or corrupt. Provide confirmed Reset career progress. No server or external dependencies.

# 8. JSON configuration

{

"version": 1,

"storageKey": "oncall.progress.v1",

"ranks": \[

{

"id": "tier1",

"tier": 1,

"name": "Identity Support Analyst",

"maxDifficulty": 1,

"requirements": {

"resolvedPacks": 0

},

"message": "Welcome to the identity support desk. Start with first-line incidents and check the evidence before making changes."

},

{

"id": "tier2",

"tier": 2,

"name": "Identity Support Engineer",

"maxDifficulty": 2,

"requirements": {

"resolvedPacksByDifficulty": {

"1": 5

},

"masteredPacksByDifficulty": {

"1": 3

}

},

"message": "You've demonstrated sound judgement across first-line identity incidents. You're now cleared to investigate more complex authentication faults."

},

{

"id": "tier3",

"tier": 3,

"name": "Senior Identity Engineer",

"maxDifficulty": 3,

"requirements": {

"resolvedPacksByDifficulty": {

"2": 8

},

"masteredPacksByDifficulty": {

"2": 5

}

},

"message": "Your investigations are consistently evidence-led. Complex identity and infrastructure incidents are now assigned to your queue."

},

{

"id": "incident_lead",

"tier": 4,

"name": "Identity Incident Lead",

"maxDifficulty": 3,

"requirements": {

"resolvedPacks": 28,

"masteredPacksByDifficulty": {

"3": 6

},

"masteredPacksPerFamily": 1

},

"message": "You've demonstrated competence across the identity estate. You're now the escalation point for major authentication incidents."

}

\],

"progression": {

"faultKey": "pack",

"ticketKey": "id",

"promotionCheck": "shift_end",

"demotionEnabled": false,

"requirePreviousRank": true,

"saveAfterCompletedTicket": true

},

"mastery": {

"requiresCorrectFix": true,

"requiresFirstFixCorrect": true,

"maxHintsUsed": 1,

"requiresCorrectPostmortem": true,

"requiresWithinSla": false

},

"shifts": {

"lengths": \[

3,

5,

"all"

\],

"allLabel": "Full unlocked queue",

"preferUnresolvedAtHighestDifficulty": true,

"preferUnseenTickets": true,

"avoidDuplicatePacksInShortShifts": true,

"refresherLength": 3

},

"families": \[

{

"id": "saml",

"name": "SAML",

"packs": \[

"case-6e269c",

"case-13a5c3"

\]

},

{

"id": "oidc",

"name": "OIDC & API tokens",

"packs": \[

"case-5a541e",

"case-e5db37",

"case-c19aec"

\]

},

{

"id": "ldap",

"name": "LDAP & directory services",

"packs": \[

"case-2dc411"

\]

},

{

"id": "radius",

"name": "RADIUS",

"packs": \[

"case-b8a405",

"case-168c58"

\]

},

{

"id": "mfa",

"name": "MFA & account security",

"packs": \[

"case-709f7a",

"case-8a3d8d",

"case-fa6eca"

\]

},

{

"id": "browser",

"name": "Browser & sessions",

"packs": \[

"case-24ce98",

"case-2b199b",

"case-5cef42",

"case-c4673f"

\]

},

{

"id": "reverse_proxy",

"name": "Reverse proxy",

"packs": \[

"case-2c3ffc",

"case-983c21",

"case-e1e875",

"case-5b9b04",

"case-772e2a",

"case-9454ce",

"case-b457c2"

\]

},

{

"id": "egress_proxy",

"name": "Egress proxy",

"packs": \[

"case-e639f0",

"case-997329",

"case-dc6fed",

"case-fd2cde"

\]

},

{

"id": "mtls",

"name": "Mutual TLS",

"packs": \[

"case-26e28f",

"case-35bfcb"

\]

}

\],

"weakSpots": {

"historyLength": 5,

"minimumAttempts": 2,

"hintWeights": \[

1,

2,

3,

4

\],

"fixWeights": {

"correct": 0,

"partial": 1,

"wrong": 2,

"collateral": 3,

"trap": 4

},

"unresolvedWeight": 4,

"thresholds": {

"developingMin": 1,

"needsPracticeMin": 3

},

"labels": {

"unassessed": "Insufficient evidence",

"strong": "Strong",

"developing": "Developing",

"needsPractice": "Needs practice"

}

},

"scoring": {

"baseResolution": 1000,

"maxTimeBonus": 150,

"hintCosts": \[

50,

150,

300,

600

\],

"fixCosts": {

"correct": 0,

"partial": 50,

"wrong": 150,

"collateral": 300,

"trap": 500

},

"correctPostmortemBonus": 200,

"minimumTicketScore": 0,

"maximumTicketScore": 1350,

"unsafeFixKinds": \[

"collateral",

"trap"

\],

"unsafeFixRemovesTimeBonus": true,

"unsafeFixGradeCap": "B",

"gradeThresholds": {

"A": 0.85,

"B": 0.7,

"C": 0.5,

"D": 0

}

},

"messages": {

"shiftStartTime": "22:00",

"shiftEndTime": "06:00",

"briefings": \[

"The evening team has signed off. Several access incidents remain in the queue.",

"Night shift is underway. Check the evidence before making changes to live services.",

"You're covering the identity estate overnight. Keep fixes targeted and leave a clear handover."

\],

"supervisorNotes": {

"cleanShift": "Good evidence-led investigation. All incidents resolved without unsafe changes.",

"unsafeFix": "Review change impact before applying fixes. Restoring access must not compromise security or disrupt other users.",

"highHintUse": "Further independent investigation is recommended. Use the available evidence before consulting the runbook.",

"slaBreach": "Some incidents exceeded their SLA. Review your diagnostic approach without compromising accuracy.",

"unresolved": "Unresolved incidents require further investigation by the incoming team.",

"mastery": "Strong diagnostic work. New technical competencies recorded."

},

"refresher": "Recommended refresher: {family}. Recent investigations required additional assistance or unsuccessful fixes.",

"promotionTitle": "Promotion confirmed",

"unlockMessage": "{count} additional tickets unlocked.",

"promotionProgress": "Next promotion: {rank}.",

"maximumRank": "You're the escalation point for the identity estate. Keep your technical skills sharp.",

"slaBreached": "SLA breached. Continue investigating and aim for a safe resolution.",

"resetConfirmation": "Reset your career progress? This will remove your rank, mastery records and shift history from this browser."

}

}

# 9. Build order and acceptance criteria

- Add progression configuration and localStorage state.

- Filter the ticket queue by rank and difficulty.

- Record resolution, mastery and weakness values.

- Evaluate promotions at shift end.

- Add career progress and weak spot displays.

- Extend briefing and results screens.

- Update scoring and test progression.

Acceptance tests: new players see only difficulty 1; duplicate variants count once per applicable difficulty; repeating an easy ticket cannot farm promotions; two hints prevent mastery but not resolution; promotion occurs at shift end; ranks survive poor performance; rolling weakness decreases with improved attempts; refresh retains completed progress; traps incur larger penalties, no time bonus and grade cap B; Incident Lead retains all tickets.

# 10. Features deliberately excluded

No XP, streaks, achievements, inventories, equipment upgrades or procedural incidents. Loop: start shift, investigate and resolve, review shift report, earn promotion or practise weak spots, next shift. Rank represents demonstrated competence, not time played.

Implementation assumptions: thresholds and scoring are proposed, not play-tested. Existing HTML and JavaScript were not supplied. This document condenses the previous response and converts visual mock-ups to prose. Pack IDs in the JSON are derived from the supplied ticket IDs; validate family assignments and difficulty totals before building.

## Decisions added after review (30 Nov)

1. **Partial fixes.** A partial fix ends the ticket as today, but it counts as "resolved, not correct": it does not count as resolved or mastered for promotion. Its penalty is 50, as in section 6.
2. **Escalate.** Add an "Escalate to the morning shift" button on each ticket. It ends the ticket as unresolved (score 0, weakness +4, supervisor note "unresolved"), then shows the postmortem answer and evidence as now. This is the only way a ticket can be unresolved.
3. **End shift.** Add an "End shift" button. Completed tickets keep their results; the current ticket is discarded, not counted as unresolved; the shift report shows what was completed. Play-test change (2026-12-01): the report also lists the unfinished ticket as open and any tickets never opened as untouched, and a shift ended with nothing finished still shows the report and counts as a shift.
4. **Verified against tickets.json:** 11 difficulty-1 tickets over 10 packs, 40 tickets at difficulty 1 or 2, 23 packs with a difficulty-2 ticket, 12 packs with a difficulty-3 ticket; the nine families cover all 28 packs exactly once. All thresholds are reachable.
