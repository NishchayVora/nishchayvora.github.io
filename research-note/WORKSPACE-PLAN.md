# Research workspace — implementation plan

## Invariants
- Preserve the original encrypted HTML payload byte-for-byte; never commit decrypted research or share keys to this public repository.
- Scientific simulations remain independent of the workspace UI; no framework migration in v1.
- The legacy sharing URL continues to open the existing document.
- New document URLs are stable, and scientific source and collaboration state remain exportable.

## Phase 1 — prototype (this branch)
- Optional isolated workspace panel after successful decryption.
- Encrypted document registry and heading outline; register prepublished encrypted documents under /research-note/documents/<slug>/.
- Comments with section anchors and selected text, author labels, replies and resolution.
- Encrypted local storage and manual exchange of encrypted event bundles.
- No external requests for comments, no plaintext storage of comment text.
- Shared-key credentials are not account authentication. Export regularly; browser storage can be lost. Manual exchange is not live sync. No automated backup.

## Phase 2 — private production deployment
- Move unpublished source, assets and server implementation to a private repo; avoid putting research content in public issues or PRs.
- Choose institutional hosting if available; otherwise evaluate a small managed service. Use HTTPS and server-side authorization on every document and API route, including assets; prevent direct origin bypass.
- Invite named collaborator accounts with owner/reviewer roles; identity from verified session, never user-supplied author names.
- PostgreSQL records: workspaces, members, documents, revisions, blocks, threads, messages, simulation states. Enforce workspace membership for reads and writes. Store durable backups and test restores.
- Migrate encrypted exchange events only with user authorization. Review data-handling and institution policy before hosting.
- Add stable authored block IDs, quote/prefix/suffix selectors, revision IDs and orphaned-anchor UI. Prototype heading IDs are derived from text/order when absent and may change.
- Add authenticated API, event IDs, idempotent writes and conflict handling; poll or stream updates. Never store sharing-link keys in query strings or logs.
- Test unauthorized requests, isolation, revocation, concurrent writes, import validation, XSS and backup restore.

## Phase 3 — scientific modules
- Define a simulation adapter: serializeState(), restoreState(state), moduleVersion, documentRevision; include units and seed if relevant.
- Attach saved states to threads. Keep simulation controls independent of document editor.
- Add persistent explicit equation/figure IDs and cross-reference index.
- Add document creation with Markdown/LaTeX export and independently executable HTML/JS simulations. Consider Tiptap only once browser editing is needed.
- Whiteboard and knowledge graph are optional later modules.

## Preview and acceptance checklist
Use a local static HTTPS server rooted at this branch (localhost works for Web Crypto). Existing encrypted note requires its original full sharing URL key and password, which are not committed. For additional notes, publish encrypted HTML wrappers at the registered paths and include the same workspace hook and credentials; the registration UI does not create documents. Do not copy decrypted notes into the public repo.
- Compare ciphertext with main; verify it is unchanged.
- Wrong/missing key or password does not mount workspace.
- Correct key opens original note; tabs, plots, animation and theme are unchanged.
- Panel opens/closes on desktop and mobile, heading links work where sections are visible.
- Save comment/reply/resolve, reload and reopen; export from one browser, import in another using same credentials; verify duplicate imports do not duplicate events.
- Wrong-key/tampered file rejected; existing data remains unchanged.
- Register a second encrypted note, open with same credentials and confirm directory shared while threads stay document-specific.
- Verify no confidential content in network logs or public repo. Existing hosting remains public ciphertext; the prototype is not a server-side authentication solution.
- Browser tests and real simulation adapter integration are required before merging.

## Known prototype limitations
Local browser data only, no verified author identity or access revocation, no automatic sync, generated heading anchors can drift, selected text is not highlighted on return, hidden tabs must be opened manually, no editor or simulation-state adapter. Shared-key holders can create/import records; local events use client clocks. Browsers without Web Locks may race across tabs. Public repository and public branches contain infrastructure only plus existing ciphertext.
