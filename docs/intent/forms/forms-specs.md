# Forms — EARS Specs

Design: `forms-design.md`

## Validation

- [x] **FORM-VAL-001**: When the user submits a form, `useConfirmedForm` shall validate the values against the form's Zod schema and, if validation fails, show the errors without sending a request.
- [x] **FORM-VAL-002**: When a form shows validation errors, it shall list every error under "Check the following" in an `ErrorSummary` at the top of the form, each linking to its field by id `{formKey}-{field path}`, and move focus to the summary.
- [x] **FORM-VAL-003**: Each form input shall have a visible label, link its description and error with `aria-describedby`, and set `aria-invalid` while invalid.

## Save flow

- [x] **FORM-SAVE-001**: While a form's submission is in flight, the form shall disable its submit control, show "Saving…", and send no second submission.
- [x] **FORM-SAVE-002**: When the API confirms a save, the form shall reset its values to `toValues` of the record the API returned, announce "Saved" through a polite live region, and let the area's mutation invalidate the affected queries.
- [x] **FORM-SAVE-003**: The form shall never show "Saved" before the API has confirmed the save.
- [x] **FORM-SAVE-004**: When a save is rejected as `validation`, the form shall keep every value, show each API field error on the field that `fieldPathForApiError` maps it to, and list errors it cannot map in the `ErrorSummary`.
- [x] **FORM-SAVE-005**: When a save is rejected as `conflict`, the form shall keep every value, state that the record changed since it was opened, and, where the form has `loadLatest`, offer "Load latest version", which asks "Replace your changes with the latest version?" and replaces the form's values with the API's current record only on "Replace".
- [x] **FORM-SAVE-006**: If a save fails as `network` or `server`, then the form shall keep every value, show "Couldn't reach OpEx" or "OpEx couldn't save this" respectively, and offer "Retry", which submits the form's current values again.
- [x] **FORM-SAVE-007**: If a save fails as `rateLimited`, then the form shall keep every value and, when `retryAfterSeconds` is known, show "Too many requests — try again in {duration}" (in seconds below one minute, otherwise in whole minutes rounded up) and disable "Retry" until that time has passed; when it is not known, show "Too many requests — try again later".
- [x] **FORM-SAVE-008**: If a save fails as `forbidden`, then the form shall keep every value, show "Your account isn't permitted to do this", and offer no retry.
- [x] **FORM-SAVE-009**: The form shall never merge the API's current record into the user's values automatically.
- [x] **FORM-SAVE-010**: If loading the latest version fails, then the form shall keep every value and show the failure as for a save.
- [x] **FORM-SAVE-011**: If a save fails for any other reason than those above, then the form shall keep every value, show "Something went wrong." with no retry, and log the failure's kind once; if it fails as `aborted` or `unauthorized`, then the form shall keep every value and show no failure.
- [x] **FORM-SAVE-013**: When a save fails as `defect`, `network` or `server` and its `ApiError` has a `reference`, the form shall show "Reference: {reference}" below the failure message, and, while the failure detail is enabled, the request line SHELL-FAIL-006 describes; the `saveFailureOf` function shall carry the `reference` and `request` from the `ApiError` into those save failures.
- [x] **FORM-SAVE-012**: The `saveFailureOf` function in `platform/api` shall map `ApiError` kinds to save failures: `validation` with its field errors, `conflict`, `network`, `server`, `rateLimited` with `retryAfterSeconds`, `forbidden`, `null` for `aborted` and `unauthorized`, and `defect` for every other error.

## Length and count limits

- [x] **FORM-LIMIT-001**: A text field with a business-rule length limit shall count length in Unicode code points.
- [x] **FORM-LIMIT-002**: While a length-limited text field holds at least 80% of its limit, it shall show a live counter "{n} / {limit}".
- [x] **FORM-LIMIT-003**: A length-limited text field shall not use the HTML `maxlength` attribute and shall never truncate typed or pasted text.
- [x] **FORM-LIMIT-004**: While a length-limited text field is over its limit, it shall show "{n} characters over the limit" and the form shall block submission.
- [x] **FORM-LIMIT-005**: A multi-select with a business-rule count limit shall show "{n} of {limit} selected".
- [x] **FORM-LIMIT-006**: While a count-limited multi-select is at its limit, it shall disable its unselected options with the reason and keep its selected options removable.

## Unsaved-changes guard

- [x] **FORM-GUARD-001**: While a form is dirty (its values differ from the last confirmed values), navigating to another path in the app shall ask "Discard unsaved changes?" with "Stay" and "Discard"; "Stay" shall cancel the navigation and "Discard" shall continue it.
- [x] **FORM-GUARD-002**: While a form is dirty, closing or reloading the tab shall trigger the browser's leave-page prompt.
- [x] **FORM-GUARD-003**: The unsaved-changes guard shall not prompt after a confirmed save, for navigation Auth & Session requests (session end, another tab's sign-out, sign-out after the user chose "Discard"), or for a change of only the query string or hash.
- [x] **FORM-GUARD-004**: When the user chooses "Sign out" while a form is dirty, the unsaved-changes guard shall ask "Discard unsaved changes?", and "Stay" shall cancel the sign-out.

## Drafts

- [x] **FORM-DRAFT-001**: While the session is `signedIn` and a form is dirty, the form shall write its values to the tab's `sessionStorage` under `opex:draft:{userId}:{tenantId or -}:{formKey}`, debounced by 500 ms.
- [x] **FORM-DRAFT-002**: A form draft shall omit the fields listed in `sensitiveFields` and every `type="password"` input.
- [x] **FORM-DRAFT-003**: When a form mounts in the `signedIn` state and a draft exists for its key that differs from its initial values, the form shall restore the draft's top-level fields that its initial values have, and show "Restored your unsaved changes" with "Discard draft", which deletes the draft and resets the form to its initial values.
- [x] **FORM-DRAFT-004**: The form shall delete its draft when it saves, when the user discards the draft, when its values return to the last confirmed values, and when the user confirms leaving with unsaved changes.
- [x] **FORM-DRAFT-008**: If a stored draft is not a JSON object, then the form shall delete it and start from its initial values.
- [x] **FORM-DRAFT-005**: The forms module shall provide `clearAllDrafts()`, which deletes every form draft in the tab.
- [x] **FORM-DRAFT-006**: While the session is `none` or `demo`, forms shall write no drafts, and the public access-request form shall write no draft in any session state.
- [x] **FORM-DRAFT-007**: If `sessionStorage` is unavailable or full, then forms shall stop writing drafts and continue to work without error.
- [x] **FORM-DRAFT-009**: When a dirty form unmounts while its debounced draft write is pending, the form shall write the draft at once, unless its draft was deleted since the last change (by a discard, a confirmed leave, or signing out) or the session is no longer `signedIn`.
