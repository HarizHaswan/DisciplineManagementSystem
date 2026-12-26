# Kolej Vokasional Arau | Discipline system improvement plan for 2027

Planning only. The Word proposal describes requested features. The supplied 36-page guideline provides the classification and process reference. The workbook supplies account candidates. The workflow, permissions and rollout below are recommendations for college review.

## Target experience

A lecturer selects a student, chooses a specific offence, records when and where it happened, describes the incident and attaches available evidence. **Simpan & Tindakan** returns a case number. KU Disiplin, KJ HEP and TPSA see the same case. One reviewer takes responsibility, records progress and communicates the outcome. A submitted allegation alone does not trigger a warning.

## 1. Prepare the data and permissions

- Back up MySQL and test restoration on a staging copy. Use incremental migrations alongside backend/sql/schema.sql. Preserve existing user IDs, student links, records and issued letters. Mark old records as historical pending an agreed counting rule. Never run the sample seed against live data.
- Read only the non-IC tab **NAMA GURU 2027 UPDATE 15.12.202**, rows 4–123. Both 2027 teacher tabs contain the same 120 distinct names in order. Exclude 2026, AKP and attendance sheets. Use name and position for reconciliation. Omit IC and phone numbers. The sheet has no login identifiers or email addresses.
- Preview new, matched and ambiguous entries against existing accounts. Assign stable usernames and retain a reviewed mapping for repeat imports. Never merge solely by name, overwrite credentials or disable absent staff automatically. Use individually distributed one-time activation credentials with a required password change in place of the proposed common password.
- Extend ADMIN/TEACHER with scoped responsibilities. Check access on the server for lists, individual records, student history, analytics, evidence, edits and PDF downloads. Keep account administration separate from case review.

| Responsibility from proposal | Proposed access | Workbook check |
|---|---|---|
| All teachers and lecturers | Submit and track own reports | 120 candidates including leadership |
| Ketua Unit Disiplin | Shared queue and investigation coordination | Confirm holder |
| Ketua Jabatan Hal Ehwal Pelajar and Timbalan Pengarah Sokongan Akademik | Shared queue, assignment and escalation | Both titles present |
| Pengarah | Oversight and authorized decisions | Title present |
| Ketua Unit Pengurusan Pelajar | Assigned student follow-up | Combined title present |
| Ketua Unit Pengurusan Asrama | Assigned hostel cases | Confirm holder |
| Kaunselor | Assigned referrals with restricted notes | Two listed |

Confirm named appointments and decision authority before granting elevated access. Allow multiple responsibilities per person.

## 2. Build the offence catalogue

Use §11.3.1, printed pages 188–200. Transcribe the Malay headings and selectable items, including nested bullying types. Store stable IDs, source references, version and active status. Separate classification from Ringan/Sederhana/Berat severity. Have KU Disiplin check every item against the PDF.

| Group | Label | Group | Label |
|---|---|---|---|
| A | Bahan Larangan | J | Telefon Bimbit |
| B | Kekemasan Diri | K | Tidak Amanah |
| C | Kenakalan | L | Seksual |
| D | Di Asrama | M | Jenayah |
| E | Kesalahan Siber | N | Kurang Sopan atau Biadab |
| F | Penglibatan Politik | O | Lucah |
| G | Buli | P | Tidak Mematuhi Masa |
| H | Ponteng | Q | Vandalisme |
| I | Rokok and Rokok Elektronik atau Vap | | |

The PDF repeats I for tobacco and vaping. Preserve separate branches under I and keep J–Q unchanged. Do not reuse old codes by letter. For example, seeded A04 combines bullying and fighting. Keep its historical label and require review before reclassification. Keep §11.4 Kes Khas separate from disciplinary totals.

## 3. Update reporting and branding

- Verify frontend/public/kvarau.png against the approved current logo. Apply it consistently to login and dashboard. The proposal includes screenshots without a separately identified replacement asset.
- In LogOffence.jsx retain student lookup. Add searchable group and item selection, Malaysia-local incident date and time, location, description and optional evidence. Keep submission time separate. Validate on both client and server and derive reporter identity from the session.
- Add private attachments with type and size checks, authorized downloads, access logs and agreed retention. Handle upload failures visibly and clean up orphan files. Make retries return the original case number.

## 4. Implement review before consequences

- Extend offenceRecordController.js and Dashboard.jsx with a shared queue filtered by owner, age and status. Use one atomic claim to prevent conflicting assignments. Record actor, timestamp, reason and changes for every transition.
- Proposed stages are Baharu → Dalam Siasatan → Disahkan or Tidak Disahkan → Ditutup. Support requests for clarification, reassignment, interventions and documented escalation. Show the reporter a limited status summary.
- Replace the immediate print prompt. Review existing 3/4/5 thresholds with leadership. Apply one approved eligibility rule across counts, analytics, warning screens and both PDF paths. Exclude pending and unsubstantiated cases. Require an authorized decision for issuance or suspension. Retain historical PDFs.
- For §§11.5.1–11.5.18 add investigation notes, referrals, parent contact, interventions and SSDM/MOEIS recording references. Track SOP 1:3:7 reporting milestones and document time outside school jurisdiction separately. Provide an urgent escalation path independent of the normal queue. Confirm local procedures before enabling deadlines. External reporting remains a staff responsibility. No automatic external submission is assumed.

## 5. Pilot and release

1. Reconcile all 120 candidates in a dry run. Repeat the import and verify zero duplicate users. Test activation and denied access for each role.
2. Compare historical records and letters before and after migration. Verify A–Q coverage, both I branches and correct local times.
3. Pilot with a lecturer and the three reviewing offices using synthetic cases. Test duplicate submits, failed uploads, simultaneous claims, unauthorized direct links, rejected cases and approved warnings.
4. Confirm the logo, role holders, shared routing versus a single selected recipient, evidence rules, historical counts and warning authority. Obtain college sign-off before activating accounts.
5. Release in batches. Monitor unassigned reports, overdue actions and failed logins. If necessary pause submissions, preserve new records and attachments, revert the interface and reconcile changes before restoring any backup.
