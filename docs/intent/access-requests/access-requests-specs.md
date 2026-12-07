# Access Requests — EARS Specs

Design: `access-requests-design.md`

## Public form

- [x] **ACCESS-FORM-001**: The access-request form at `/request-access` shall be reachable in every session state, and linked from the landing page, the demo indicator, the sign-in pages, and the "no access yet" page.
- [x] **ACCESS-FORM-002**: The access-request form shall ask for email (required, at most 254 characters, in the API's email shape), name, company, and role at the company (each required, at most 100 code points), the team the requester wants access to (optional, at most 100 code points), and the reason (required, at most 2,000 code points), where required means not blank once trimmed.
- [x] **ACCESS-FORM-003**: The access-request form shall include a honeypot field named `website` that is visually hidden, removed from the tab order, hidden from assistive technology, and submitted as entered.
- [x] **ACCESS-FORM-004**: While the session is `signedIn`, the access-request form shall pre-fill Email from the session and keep it editable.
- [x] **ACCESS-FORM-005**: The access-request form shall submit `POST /v1/access-requests` without an `Authorization` header and shall write no draft, in every session state.
- [x] **ACCESS-FORM-006**: When the API accepts an access request, the form shall be replaced by "Thanks — your request has been sent. If it's approved, you'll receive an email with a temporary password.", the same in every case and without repeating the submitted values, followed by "Back" to the previous page when the form was reached from inside the app and otherwise "Go to OpEx" linking to `/`.
- [x] **ACCESS-FORM-007**: When the API rejects an access request as invalid, the form shall place each error whose pointer names a form field (`/email`, `/name`, `/company`, `/role`, `/team`, `/reason`) on that field and list any other error in the summary.

## Administrator's list

- [x] **ACCESS-LIST-001**: The access-requests area descriptor shall have id `access-requests`, group `administration`, label "Access requests", scope `global`, capability `readAccessRequests`, `availableInDemo: false`, and `usesDateRange: false`, at `/admin/access-requests`, loaded lazily.
- [x] **ACCESS-LIST-002**: The access-requests list shall show each request's submitted time in the browser's time zone, name, email with a copy button, company, team ("—" when there is none), role, and reason, newest first.
- [x] **ACCESS-LIST-003**: The access-requests list shall request 25 requests a page from `GET /v1/access-requests`, show "Older" only when the page has a `nextCursor` and "Newer" only past the first page, return to earlier pages from the cursors visited, and never load every request to page or filter in the browser.
- [x] **ACCESS-LIST-004**: The access-requests list shall show no search box, because the API offers no search.
- [x] **ACCESS-LIST-005**: The access-requests list shall show each reason truncated to one line with "Show more", which expands it in place and becomes "Show less".
- [x] **ACCESS-LIST-006**: The access-requests list shall render every requester-supplied value as plain text, with no HTML, Markdown, or automatic linking.
- [x] **ACCESS-LIST-007**: The access-requests list shall offer no action that changes a request.
- [x] **ACCESS-LIST-008**: When the administrator turns on "Show suspected spam", the list shall show the first page of requests the API marked as suspected spam (`suspectedSpam=true`), and when it is turned off, the first page of the others.
- [x] **ACCESS-LIST-009**: When the administrator chooses "Copy" for a request, the list shall copy its email to the clipboard and say "Copied", or "Couldn't copy" if the browser refuses.
- [x] **ACCESS-LIST-010**: When a page of the list is empty, the list shall show "No access requests yet", or "No suspected spam" while showing suspected spam; when a page fails to load, it shall show the shell's data-failure presentation with retry.
