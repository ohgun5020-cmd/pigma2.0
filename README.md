# PIGER 2.0

Clean local workspace for the Figma-to-PSD plugin.

## Responsive Memory Planning

PC <-> MO design AI assist planning, the locked phase-1 decisions, the schema notes, and the safe implementation order live in:

- [RESPONSIVE_MEMORY_PLAN.md](RESPONSIVE_MEMORY_PLAN.md)
- [RESPONSIVE_MEMORY_SCHEMA.md](RESPONSIVE_MEMORY_SCHEMA.md)
- [PC_MO_ENGINE_REFACTOR.md](PC_MO_ENGINE_REFACTOR.md)

The current refactor direction is:

- keep provider support model-agnostic with OpenAI/Gemini adapters
- keep the section-rebuilt renderer as the main path
- keep responsive memory as reusable evidence, not as prompt stuffing
- move more authority into deterministic rules for target width, safe area, minimum text, and touch targets
- treat clone-first mobile draft logic as legacy fallback only

Execution README for the next internal-app flow:

- [AI_APP_INTERNAL_PROCESS_README.md](AI_APP_INTERNAL_PROCESS_README.md)
  - Defines the target plugin state machine, the one-call planner rule, cache strategy, width-profile handling, validator/repair layer, and rollout order for the in-app PC -> MO flow.

Phase 1 currently fixes these decisions:

- UI entry lives in `Settings > 학습 메모리`, not in the `편집하기` tab.
- The canonical memory format is `JSONL`.
- `clientStorage` is cache-only, not the canonical source of truth.
- Node-level plugin data stores only lightweight anchors such as ids, roles, and fingerprints.
- Existing `편집하기` runtime flows stay untouched until memory import/export and dry-run analysis are stable.

Safe implementation order:

1. Lock product decisions and freeze schemas.
2. Add a dedicated responsive memory storage layer.
3. Add `Settings > 학습 메모리` UI controls.
4. Ship `JSONL` export and import before any live design mutation.
5. Add read-only pair analysis for two selected frames.
6. Append dry-run pair, match, and rule records into memory.
7. Add lightweight node anchors.
8. Add internal app sync.
9. Only then retrieve memory inside `편집하기`.

## Copy Comments in v2.9.6

Open the same PIGER version in both files on one device. Choose **편집하기 → 레이어 정리 → 댓글 복사·붙여넣기**. Each user clicks **Figma 계정 연결**, checks that the browser shows the same six digits, and authorizes access with their own Figma editor account. The account needs access to the source and permission to comment on the destination. If Figma says the app is under review, retry after public approval.

1. **File A** — Select one source frame or section and click **댓글 복사**. The panel shows the source file, page, selection name and comment count when the device has saved the copy.
2. **File B** — Select the existing destination frame or section of the same type and size. Open the same tool if it is closed. The panel picks up the saved copy automatically, even if B was already open. Check the destination and click **댓글 붙여넣기**.

When Figma supplies a file key or verifiable editor URL, the two buttons work directly. [Public plugins have limited access to the file key](https://developers.figma.com/docs/plugins/api/figma/). If **이 파일을 연결하세요** appears, select the frame or section on the canvas, copy its link with **Ctrl+L** (Mac **⌘L**) and paste it into the field with **Ctrl+V** (Mac **⌘V**). Do this for each file that prompts you. Linking a file never posts comments.

The optional **이 기기에서 파일 연결을 7일간 기억** setting stores up to 12 file references locally. Each reference includes the account ID, file key and name, page IDs, session number and expiry. It contains no comment text or sign-in credentials. A unique match in the same tab can be reused for eight hours. A new session may offer **이전 연결 사용**. PIGER checks the remote file name and selected node ID, name, type, position and size before using a saved link in a new plugin window. If the match is ambiguous, provide a fresh link. **파일 연결 지우기** removes one association. **연결 해제** clears the saved connection, copy and file references.

**댓글 선택** lets you choose threads, replies and resolved comments. The default includes all open threads and their replies. Only an explicit paste or resume posts to the selected destination. Posting through the [Figma comments API](https://developers.figma.com/docs/rest-api/comments-endpoints/) can notify collaborators. PIGER leaves the design and system clipboard alone. If a nested frame has moved, the comment falls back to its original relative position inside the selected item. **링크로 댓글 복사** remains available for different sizes and ID-matched file duplicates.

**중단** stops subsequent requests. An in-flight request can finish. **댓글 이어 붙이기** checks the destination for existing posts before resuming. Success removes the saved pins. **비우기** discards an unused copy. Copies expire after one hour.

The connected account authors the new comments. The original author and thread number appear in the text. Replies follow in chronological order. Previously resolved threads are optional and are posted open with a check mark. Ambiguous pins are skipped. Attachments, reactions, original timestamps and authorship cannot be recreated.

### Hosted Figma OAuth

- The [OAuth app](https://developers.figma.com/docs/rest-api/oauth-apps/) needs `file_content:read`, `file_comments:read`, `file_comments:write` and redirect `https://pigerplugin.com/api/plugin/figma/callback`. Public access depends on Figma review and release of this plugin version.
- The plugin uses the [currentuser permission](https://developers.figma.com/docs/plugins/manifest/) to compare the editor account ID with the OAuth grant and to recognize the active tab. It does not read the user's name or photo for this check. If either account cannot be verified, comment transfer stops. Figma controls OAuth approval, so the plugin has no date-based switch or shared user token.
- The PIGER server exchanges a one-time code with PKCE. Only an encrypted session handle persists on-device. The plugin uses the short-lived access token in memory for direct calls to Figma. No refresh token is saved. Disconnect to clear the session, or revoke the app in Figma account settings.
- The panel checks device-local storage on open, focus, visibility and selection changes, and every 1.5 seconds while visible. When the copy changes, it loads the threads directly from Figma using the saved source file key, comment IDs, layer names and pin geometry. The device copy also includes the source file, page and selection names. Deleted threads are skipped. The source must remain accessible. The panel never reads the system clipboard. If a selection link is entered, it passes only the file key and node ID to the runtime for validation. PIGER’s OAuth service receives no design data or comments.
- Rebuild with `pwsh -File .\build-patched-main.ps1`. Run `node --test verify-comment-copy.js` for isolated plugin tests. The server tests live in the web repository. The legacy Windows scripts are only for the earlier v2.9.0 development build.

## Plugin Manifest

- Name: `PIGER - PSD-ready handoff`
- Plugin ID: `1648522749593358950`
- API: `1.0.0`
- Main bundle: `code.patched.js`
- UI entry: `ui.html`

### PIGER 2.9.18 editing tools

Open **Edit → Align & adjust** for the new drawing and layout commands. They create editable copies on the current page and check the generated layers against the input. The source stays in place.

- **Multiple strokes** accepts one editable text layer, shape, vector or frame. Stack up to five inside or outside strokes, choose colors and set widths from 0.1 to 100 px. Each layer contains the cumulative width for its own side. Select the generated frame to read the widths back. After changing the face text, create a new copy from that frame to refresh the outlines. Image fills follow their shape's outline.
- **Responsive table** reads pasted spreadsheet data or quoted CSV. Use one header row, 1–50 data rows, 2–8 columns, up to 2,000 characters per cell and 50,000 in total. Create a desktop table, mobile cards or both. Each output uses auto layout with wrapping text and content-based row heights. The two layouts are independent. Select a generated frame to reuse the current cell values in the editor.
- **Edit → Images → Save WebP** renders the selection locally at the chosen scale or width. Set a per-file KB target for automatic quality selection. Multiple files export as one ZIP. An unreachable target blocks saving. WebP supports up to 16,383 pixels per side. Reduce the scale to export taller frames.

Build with `build-patched-main.ps1` and check `node sync-piger-ui.js --check`. Run `node --test verify-piger-graphics.js verify-piger-runtime.js` for data integrity, stale selections and rollback. Run `node --test verify-piger-ui.js` for the two customer and admin layouts, localized dialogs and WebP downloads. Optional output directories are `PIGER_GRAPHICS_DIR`, `PIGER_WEBP_QA` and `PIGER_MINI_QA`.

### PIGER 2.9.17 policy links

In the compact window, open **Settings → Account & help**. In the admin panel, open **Settings**. Terms, Privacy and Refunds open the matching page on `https://pigerplugin.com` in the current plugin language. Automatic mode uses the language actually displayed by the plugin. The URL contains only the lowercase locale (`ko`, `en`, `es`, `ja`, `zh-cn` or `pt-br`) and the document path (`terms`, `privacy` or `refund-policy`).

Run `node --test --test-name-pattern="policy links" verify-piger-ui.js` to check the two layouts, language changes, link labels and single external navigation per activation.

### PIGER 2.9.14 customer window and B admin panel

PSD export serializes each editable layer's text into the `TySh` engine data. Keep `Txt2` at document level. Copying the layer engine data into that second tag on individual layers triggered an unreadable-data warning in Photoshop 2027. The UI regression test reads the actual layer records in both standalone and zipped PSDs.

The top-level writer can add variable font axes for a document of single-style horizontal Inter or Noto Sans KR text boxes. `piger-ui/variable-type.js` checks every story and its index before attaching the document resource. Other layouts, including point text, multiline runs and unsupported fonts, still use editable layer data. Font files must be available in Photoshop. Compare tracking in thousandths of an em and check the baseline again after editing. For vector layers, the original SVG viewport and fractional origin determine path scale when a matching zero-origin viewport is available.

The plugin opens a 270 × 212 **PSD Export** tab for signed-in non-admin users. Preview, options, results and native dialogs grow to fit the task. Admins start in the 270 × 560 B panel. Choosing **Settings → Plan status → Preview customer mode** makes the small PSD Export tab the default on subsequent launches on any device signed in to the same PIGER account. Use the **Admin** button in the header or **Settings → Return to admin** to restore the B panel as the default. The authenticated plugin sends the choice to `/api/plugin/view` and reads it with the next login or session response. Open panels keep their current layout during a task. A local 2.9.13 customer choice is imported once if the account has no choice yet. An interrupted save retries on the next launch only if the server revision still matches. Older servers retain local behavior. The layout leaves permissions and usage limits intact. The original login gate remains in charge while signed out. Both layouts support system, light and dark themes in Korean, English, Spanish, Japanese and Simplified Chinese.

The first tab shows the selected roots, usage and a direct export button. Select the preview to expand it. **Edit** opens the second tab by category. The favorites shelf is initially open, can be collapsed, and reopens on the next visit. Choose **View all** to see all 32 tools at 270 × 560. Drag favorites to reorder them directly on the shelf or in **Manage**. The first three also appear in **View all** and can be reordered there. A click launches the tool. Dropping outside or pressing Escape cancels a drag. The arrows in Manage move by one position. The number keys are unassigned. Press `/` or Ctrl/Cmd + F from either tab to search. **Pin** switches the grid to selection mode.

While the single approval request runs, the customer and admin panels show a spinner and an indeterminate progress bar. The exporter yields for the first paint and waits for approval before starting. Export cleanup tracks its own temporary frames so unrelated parts of a large page are left alone.

Both views report **Checking server → Analyzing layers → Creating PSD → Preparing to save**. The middle stages repeat for each frame in a batch. Counts use the current frame and its layers. The save-ready view means the plugin handed the file to the download link. The OS file dialog's outcome is unavailable to this flow.

`psd-export-batches.js` limits concurrent export to four eligible small sibling shapes (one megapixel each and two in total). Text, masks, effects and other complex layers retain their serial path. A rejected shape is retried in order. Image fills reuse an original from `psd-original-image-smart-object.js` only when both the layer ID and the image hash match the current export. Cancelling an initial image scan drops that job before the host starts collecting its layers. For eligible multi-frame runs, `piger-ui/export-flow.js` requests at most one subsequent frame while the current PSD is assembled and reuses the writer's PNG promises. Keep the main and UI bundles together.

Login and session responses supply the current balance for display. Each export still needs its own server approval. Clients send `deferUnlimited` to the consume endpoint. Only an explicit `recordOnSuccess` with a server-confirmed unlimited plan allows the plugin to send statistics to `/api/plugin/psd-usage/complete` after a new PSD or ZIP is ready. An incomplete export has no charge to reverse in that path. A delayed or retried completion uses the original key and cannot consume a finite credit. If the plugin closes before delivery, the unlimited usage counter may lag. Servers without this response flag continue to use reservations.

The PSD usage gate in `ui.html` reads the native root count and checks the selection, account and output settings at approval. A successful consume authorizes that request even if the returned remaining balance is zero. Only the next request is blocked. Cancelled or failed exports and lost approval responses use the same request key for release. These checks apply in both customer and administrator layouts. Use the local meter in `verify-piger-customer-ui.js` to exercise finite balances, retry and cancellation without spending a customer's credits.

Edit `piger-ui/customer.js` for routing, `customer-views.js` for screens, `customer-media.js` for preview state, `customer-tools.js` for the five groups and 32 public tools, and `customer.css` for their layout. Labels and stable tool IDs live in `piger-ui/strings.js`. The original edit buttons handle requests, plan checks and dialogs. Favorites use the existing shortcut buttons and storage. The pointer interactions in `customer-order.js` pass visible positions to `pin-order.js` so hidden pins stay in place. `ai-settings-storage.js` queues writes and discards stale reads. Keep the customer list restricted to the five public groups even during admin preview. The design source's Lucide assets are covered by [the bundled license](piger-ui/LICENSE-lucide.txt).

`piger-ui/customer-commands.css` controls the compact rows, grid and search. `customer-motion.js` renders the four poses for each of the 32 tools from `customer-motion.json`, with a shared geometry and separate dark and light colors. Hover with a mouse or focus a tool with the keyboard to preview the action without running it. Keep pointer-enter and leave events paired because a delayed CSS hover query can be false in Figma Desktop. Reduced motion displays the last pose. The `tile_`, `row_` and `find_` strings supply short grid names, quick action labels and alternate search terms. Each `hint_` string describes the outcome in the five UI languages alongside a wordless film. Keyboard focus and pointer hover use the same description. Keep the full name accessible even if a label overflows.

The Community manifest uses the existing plugin ID with private APIs disabled. Comment transfer uses the public file-link flow when no editor file key is available. A Community update does not grant approval to the separate Figma OAuth application.

Run `node sync-piger-ui.js` after a UI edit. It embeds `ai-design-chat-ui.js` and `ai-color-extract-ui.js` directly in `ui.html` in their original load order. The distribution needs only `manifest.json`, `code.patched.js`, `ui.html` and the icon license. It also installs the export queue hook and embeds the handoff, style and panel blocks in `ui.html`. Rebuild the main bundle with `.\build-patched-main.ps1` after a host change. The build runs the UI sync. Keep the source and generated entry points together.

`piger-selection-preview.js` renders up to three selected nodes locally. Standard thumbnails use a 112 px longest edge. Expanded previews use 416 px for one frame or 260 px per frame for a stack. Stale and unsafe requests fall back to a type icon. The lightweight count in `piger-customer.js` skips expensive selections and counts each hidden subtree once.

Frame relaunch uses both an export ticket for the host's resolved roots and a success acknowledgement from `piger-ui/handoff.js` after the file is assembled. Only successfully exported frames receive the two localized Properties commands. The private `piger-export-v1` data contains package, text, image and hidden-layer modes. Opening a command restores the options for that frame. Export still requires the native action and quota check. Returning to the canvas closes the plugin. Clicking the frame name explicitly reselects it on the same page. Test a real Properties panel separately on a development file before release.

Run the following checks with Node.js 24. The UI check uses Playwright Core 1.60.0 and its matching Chromium. Install the browser once if needed. A separate test directory keeps test dependencies out of the plugin.

```powershell
node sync-piger-ui.js --check
node --test verify-piger-runtime.js verify-piger-customer-runtime.js verify-psd-variable-type.js
node verify-figma-runtime-syntax.js code.patched.js
$testDir = Join-Path $env:TEMP 'piger-browser-tests'
npm install --prefix $testDir --no-save playwright-core@1.60.0
$env:PW_CORE = Join-Path $testDir 'node_modules/playwright-core'
node (Join-Path $env:PW_CORE 'cli.js') install chromium
node verify-piger-ui.js
```

The tests load both manifest entry points with an in-memory Figma host, synthetic account and quota responses, and a headless browser with network access blocked. They exercise PSD creation and reimport, archive contents, cancellation, retry, file validation, plan changes, keyboard controls and translated layouts. They leave live accounts, billing and Figma files untouched. Native title-bar behavior and real service integrations still require a separate Figma run.

The browser suite includes the original B regressions against a host without the compact-window handshake, the admin layout with the new host, and the customer flows. The 240-screen matrix exercises 24 UI states, five languages and two themes. It checks 960 localized search terms and stops 320 route checks at the native tool buttons. Motion tests cover 256 poses across the two themes, quick pointer exits, reduced motion and fallback tooltips. Separate tests run representative actions, including offline GIF and APNG conversion. Set `PIGER_MINI_QA` to a local directory to write the 240 PNGs and `checks.json`. The optional `PIGER_QA_POSTER` path uses the approved source poster for test previews and requires `sharp` in the test environment. Keep test assets outside the shipping UI.

## Folder Layout

- `manifest.json`
  - Local Figma plugin manifest.
- `ui.html`
  - Single source of truth for UI edits.
  - Also owns the PSD/AI/EPS/PDF/SVG import dispatcher, including the PDF.js-backed AI/PDF SVG-first path and the Ghostscript/PDF.js-backed EPS SVG-first path with bitmap fallback rules.
- PDF.js web assets
  - PDF.js is no longer bundled into the plugin folder. Upload the external `pdfjs` folder, then point `window.__PIGER_PDFJS_ASSET_BASE_URL__` at that hosted directory.
  - Current public asset base: `https://pub-8e2f2ec9d22c4c97b52fe244b86bc4cf.r2.dev/pdfjs/`.
- Ghostscript web assets
  - Ghostscript is no longer bundled into the plugin folder. Upload `gs.js`, `gs.wasm`, and `LICENSE` from the external `ghostpdl` folder, then point `window.__PIGER_GHOSTSCRIPT_ASSET_BASE_URL__` at that hosted directory.
  - Current public asset base: `https://pub-8e2f2ec9d22c4c97b52fe244b86bc4cf.r2.dev/ghostpdl/`.
  - R2/CORS note: browser/Figma runtime loading needs `GET` and `HEAD` allowed from `*` or from Figma origins.
  - License note: Ghostscript is AGPL-3.0-or-later unless replaced with a commercial build.

## Remote Asset And Notice Strategy

Use Cloudflare R2 only for data that can safely fail without corrupting PSD/export results, or for large runtime assets that would otherwise push the plugin over Figma's package size limit.

Good R2 candidates:

- Large import runtimes: PDF.js module/worker, PDF.js cmaps, PDF.js standard fonts, Ghostscript JS/WASM.
- Future large AI/EPS/PDF helper assets, workers, WASM files, model-independent dictionaries, and sample import files.
- Public release notes, update notices, maintenance messages, tutorial images, and downloadable test assets.
- A small non-executable JSON notice file for the Settings tab, for example `notices/piger-notices.json`.
- A small version metadata block for Settings footer status, such as latest public version, minimum supported version, and the Community update URL.

Keep inside the plugin bundle:

- PSD conversion rules, text placement formulas, font line-height correction logic, and any code that affects export fidelity.
- Font-specific correction tables for LG EI Text, LG EI Headline, Inter, Roboto, and similar fonts.
- Any fallback needed for offline or restricted-network usage.

Rationale:

- Notice/release-note JSON is low risk because the plugin can ignore it when the network is unavailable.
- Version metadata is display-only. The actual plugin package version still comes from the published Figma plugin build.
- Font and PSD correction logic should stay local because export quality must not depend on network speed, R2 availability, cache state, or a remote JSON mismatch.
- Do not fetch and execute remote JavaScript from R2. Remote files should be static runtimes already declared by the plugin flow, static assets, or JSON data that is parsed defensively.
- The Settings tab can add a "Notices" category that reads remote release notes when available and falls back to a local "No current notices" state.

Current notices URL:

- `https://pub-8e2f2ec9d22c4c97b52fe244b86bc4cf.r2.dev/notices/piger-notices.json`

Local source before upload:

- `C:\Users\메이크잇_03\Desktop\piger-ghostscript-web-assets\notices\piger-notices.json`

Recommended notice JSON shape:

```json
{
  "schemaVersion": 1,
  "updatedAt": "2026-06-08T00:00:00Z",
  "defaultLocale": "en",
  "version": {
    "latest": "2.8.0",
    "minimumSupported": "2.8.0",
    "channel": "stable",
    "message": "Latest public build is available from the Figma Community listing.",
    "communityUrl": "https://www.figma.com/community/plugin/1648522749593358950"
  },
  "items": [
    {
      "id": "pdf-eps-assets-r2",
      "type": "release",
      "severity": "info",
      "title": "PIGER 2.8 update",
      "body": "",
      "bullets": [
        "PDF import has been updated.",
        "AI import has been updated.",
        "EPS import has been updated.",
        "PSD export keeps text and font results reliable."
      ],
      "publishedAt": "2026-06-08T00:00:00Z",
      "visible": true
    }
  ]
}
```

- `code.js`
  - Base main/plugin bundle.
- `code.patched.js`
  - Runtime main bundle referenced by `manifest.json`.
- `build-patched-main.ps1`
  - Rebuilds `code.patched.js` from `code.js` and applies patch steps.
- `psd-import-text-fix.js`
  - Source of truth for the PSD import text guard patch.
- `psd-export-boundary.js`
  - Source of truth for the PSD export message boundary patch.
- `ai-settings-storage.js`
  - Source of truth for plugin-side AI settings persistence via `figma.clientStorage`.
- `piger-web-integration.js`
  - Source of truth for plugin-side PIGER web connection persistence via `figma.clientStorage`.
  - The web app remains the source of truth for account, billing, and plan status; the plugin only stores server URL + plugin token and reads the current plan for lightweight UI state and future feature gating.
- `ai-responsive-memory.js`
  - Source of truth for responsive memory cache state and JSONL import/export plumbing.
- `ai-responsive-pair-analyzer.js`
  - Source of truth for the read-only PC/MO pair analyzer that classifies two selected frames and appends draft pair, section-example, rule, and aggregate records into responsive memory.
- `ai-llm-client.js`
  - Source of truth for provider-aware OpenAI/Gemini API requests and JSON parsing.
- `ai-design-read.js`
  - Legacy inactive source for the old design-read pipeline. `build-patched-main.ps1` does not bundle it; active hidden compatibility for old design-read messages lives in `ai-accessibility-diagnosis.js`.
  - Do not edit this file for shipped behavior unless the feature is deliberately revived and added back to the build.
- `ai-typo-audit.js`
  - Source of truth for the third AI button's typo audit and Figma annotation apply pipeline.
  - Keep this audit conservative: skip cosmetic bracket/spacing cleanup and only keep spacing issues when a word is visibly broken into fragments, such as `app le -> apple`.
- `ai-pixel-perfect.js`
  - Source of truth for the pixel-perfect button's decimal filtering, AI snap decisions, and apply pipeline.
  - Keep the default correction scope limited to `x`, `y`, `width`, and `height`; broader style snapping should live in a separate tool so this action stays fast and predictable.
- `delete-hidden-layers.js`
  - Source of truth for the hidden-layer delete button's local cleanup and apply pipeline.
- `clear-frame-guides.js`
  - Source of truth for clearing ruler guides from selected frames.
- `original-image-download.js`
  - Source of truth for the original-image download button's plugin-side image-hash collection and byte export pipeline.
  - In the externalized UI, 1-2 images download individually and 3 or more are packaged into a ZIP automatically.
- `ui-ai-correction.js`
  - Reference mirror for older AI correction UI logic. Runtime source of truth currently lives in `ui.html`; do not wire this file into `ui.html` unless the source boundary is deliberately redesigned.
- `externalize-embedded-ui.js`
  - Replaces embedded `figma.showUI(...)` HTML with `__html__`.
- `sync-pdfjs-inline-assets.js`
  - Removes any stale inline PDF.js asset block from `ui.html`; PDF.js is loaded from the hosted web-assets directory at runtime.
- `verify-externalized-ui.js`
  - Fails if a bundle stops using `figma.showUI(__html__, ...)`.
- `verify-ui-source-boundary.js`
  - Parses live UI scripts and keeps `ui-ai-correction.js` as a reference mirror instead of a second live controller.
- `text-import-guard.contract.json`
  - Contract for the import text guard.
- `verify-text-import-guard.js`
  - Verifies the import text guard survives source and build output.
- `text-export-guard.contract.json`
  - Contract for the export-side text guard.
- `verify-text-export-guard.js`
  - Verifies the export-side text guard survives source and build output.
- `text-highlight-bounds.contract.json`
  - Contract for text highlight range measurement, line/box row stabilization, and explicit source-range application, especially center/right aligned partial selections.
- `verify-text-highlight-bounds.js`
  - Verifies highlight measurement keeps direct selected-range bounds first, uses the clone row only as fallback, does not reintroduce aligned-row y drift, keeps line highlights on the same stabilized rows as box highlights, and keeps apply messages pinned to the UI-confirmed source range.
- `psd-export-boundary.contract.json`
  - Contract for the export-side runtime message boundary.
- `verify-psd-export-boundary.js`
  - Verifies the export-side boundary survives source and build output.
- `verify-figma-runtime-syntax.js`
  - Fails when source patch files contain plugin-runtime syntax that Figma has rejected locally, such as object spread, `??`, or `?.`.
- `sync-embedded-ui.js`
  - Legacy escape hatch. Avoid this in the normal workflow.

## Clean 2.0 Scope

This `2.0` folder intentionally keeps only the runtime, patch, and verification files that are needed for local plugin work.

Not copied forward from `piger1.7`:

- `.old/` backups
- debug screenshots and ad-hoc specs
- mojibake audit artifacts

## Safe Workflow

Runtime note: the active AI correction UI logic currently lives inline in `ui.html`, so replace old bootstrap blocks instead of stacking duplicate copies.

Before changing code, read this README and the relevant feature work-log section first. If a task reveals an important source-of-truth rule, build quirk, verification step, or regression note that future work should preserve, add it back to this README instead of leaving it only in chat.

### Hidden Menu Policy

Keep these AI feature entries hidden in the plugin UI. Do not turn them into visible paid-plan teasers or disabled/locked menu items unless the product decision explicitly changes.

- `aiDesignChatGroup`: `AI 디자인 채팅`
- `aiImageGenerateExtendGroup`: `이미지 생성/확장`
- `aiOriginalVideoExtractButton`: `AI 영상 생성`

Plan-gated disabled buttons are for visible ordinary editing tools only. The three AI entries above should stay hidden so they do not reappear while adjusting Free/Basic/Pro gating.

### Free Beta Plan Gating

Free beta access is for non-AI features only. Do not treat a beta `effectiveTier` as AI access.

- Account state should publish separate `nonAiEffectiveTier` and `aiEffectiveTier` values.
- Feature gating should use `nonAiEffectiveTier` for local editing tools and `aiEffectiveTier` for tools that call OpenAI, Gemini, or PIGER server AI.
- Server AI checks should rely on `serverAiEnabled`, not `effectiveTier >= 2`.
- During the active beta period, authenticated Free accounts should treat PSD creation/export quota as unlimited even if the legacy Free quota response still reports 5 total exports.
- Current Edit-tab AI actions are: `typo-audit`, `typo-fix`, `translate`, `read-design`, `design-consistency`, `design-consistency-clear`, `image-text-feasibility`, `color-extract`, `image-reference-search`, `image-composite`, `image-gpt-rerender`, `image-prompt-edit`, `image-extend`, `ai-video-generate`, the design-assist actions, and the hidden AI design chat controls.
- Local Edit-tab tools such as `pixel-perfect`, `image-sharpen`, `image-auto-tone`, `image-merge`, video GIF/APNG conversion, layer cleanup, text highlight, and text style/line-height cleanup do not call AI and should remain usable on the Free tier.

### PSD Shadow Export Note

- Figma nodes can use four outer shadows as a deliberate 360-degree product shadow system. Preserve each shadow's own X/Y, blur, spread, color, and opacity values.
- Do not average or collapse those four shadows into one visual value as the primary export path; that destroys the design intent.
- Photoshop did not reliably display `lmfx` multi-shadow blocks in local testing. For bitmap layers with multiple outer shadows, export a parent group containing the content layer plus `Drop Shadow 1..n` carrier layers. Each carrier keeps one native `lfx2` drop shadow so Photoshop shows the effect while preserving the four unique shadow values.
- A single merged `lfx2` shadow is only a compatibility fallback, not the desired representation for multi-shadow product layers.

### White Screen Postmortem

- Symptom we hit in `2.0`:
  - the plugin opened as a blank white panel and Figma felt frozen right after launch
  - the console kept repeating permissions-policy warnings such as `camera is not allowed in this document`, `microphone is not allowed in this document`, `clipboard-write is not allowed in this document`, and `display-capture is not allowed in this document`
- Actual root cause:
  - the `디자인 일관성` UI bootstrap in `ui.html` created a `MutationObserver` that watched the same button attributes that `syncButtonState()` was mutating
  - the observer watched attributes such as `title`, `aria-label`, and `disabled` on the design-consistency button while `syncButtonState()` wrote those same attributes
  - that self-observing loop froze the UI iframe
- Important takeaway:
  - the repeated permissions warnings were noise in this case, not the freeze trigger
  - if the plugin whitescreens again, isolate `ui.html` vs `code.patched.js` first with a minimal UI or script bisection before assuming the console warnings are the cause
- Prevention rule:
  - do not observe attributes that are updated in the same callback path
  - keep button-state syncing one-way instead of observing your own writes

### AI Correction Stability Worklog

Current stabilization target: keep the plugin alive while reducing the hidden coupling between AI correction UI scripts, plugin-side message handlers, and long-running Figma document scans. Work one step at a time; after each step, rebuild, run automated checks, reload the local plugin in Figma, and do only the manual tests listed for that step before continuing.

#### Current findings

- `code.patched.js` is built from `code.js` plus appended source patch files in `build-patched-main.ps1`.
- Most plugin-side feature patches wrap `figma.ui.onmessage` and pass unknown messages to the previous handler.
- `ai-design-chat.js` is appended after the main patch array, so it becomes the top-level message wrapper. Its pass-through behavior is especially sensitive.
- `ui.html` is the live UI source. `ui-ai-correction.js` still contains similar AI correction logic and should be treated as a mirror/cleanup target until the source-of-truth boundary is simplified.
- Multiple UI modules observe `data-ai-correction-tab`; tab changes can fan out into several cache requests and state refreshes.
- Automated message checks now cover handler pass-through and direct UI-to-runtime message type coverage via `verify-message-handler-pass-through.js` and `verify-ui-runtime-message-types.js`.
- Design Assist is retired for now. Keep the disabled UI stub only where other UI modules still call `window.__PIGER_AI_DESIGN_ASSIST__`; do not reintroduce plugin runtime messages unless the feature is deliberately revived with a real handler.
- The visible UI does not expose design-read/accessibility as a normal user action. `aiReadDesignButton` is hidden/debug-only; `ai-accessibility-diagnosis.js` remains bundled for compatibility, while `ai-design-read.js` is inactive legacy source.
- Use the active menu map below before choosing manual tests. A source file is not a manual-test target unless a visible button or active runtime path reaches it.
- Long-running risk is highest around the shared image source/apply bridge in `ai-image-shared-bridge.js`, then full-tree scans in bundled AI correction features such as accessibility compatibility, design consistency, typo, and pixel-perfect features. The direct image-upscale UI has been removed for now, but this file still backs visible image tools such as image extend, prompt edit/generation, reference search, image merge, and image text extraction.
- Pixel-perfect default correction scope is `x`, `y`, `width`, `height`, `fontSize`, and auto-layout spacing/padding only. Broader style snapping belongs in a separate feature.

#### Active menu map

Use this map for stability work and manual tests. "Visible" means the user can normally click it in the current `편집하기` UI. "Hidden" means the element or source exists but should not be used as a manual test unless the feature is deliberately revived.

- Main tabs visible: `만들기`, `가져오기`, `편집하기`, `설정`.
- Runtime-hidden group: `디자인 어시스트` exists in HTML, but `DESIGN_ASSIST_ENABLED = false` hides it at startup.
- Visible AI chat helpers: `다시 캡처`, `대화 비우기`, chat restart/send controls.
- Visible 검수 action: `오타 검수`.
- Hidden 검수 actions: `접근성 검수`, `디자인 일관성 검수`, `검수 주석 정리`.
- The 레이어 정리 menu includes `잠긴 레이어 해제`, `연결된 컴포넌트 해제`, `오토레이아웃 전체 해제`, `숨겨진 레이어 삭제`, `프레임 가이드 전체 지우기`, `레이어 이름 찾기/바꾸기`, `댓글 복사·붙여넣기` and `긴 프레임 나누기`.
- Visible 정렬/교정 actions: `정수 픽셀 정렬 교정`, `버튼 사이즈 자동 맞춤`, `기울기 보정`, `모서리 둥글기 조정`, `픽셀 교정 주석 삭제`.
- Visible 텍스트 actions: `오타 직접 수정`, `텍스트 번역`, `텍스트 하이라이트`, `텍스트 행간 조정`, `오타 주석 삭제`.
- Visible 이미지 보정 actions: `이미지 보이는 영역 맞춤`, `원본 크기 맞춤`, `원본 이미지 저장`, `선명도 보정`, `색감 자동 보정`, `색상 추출`, `참고 이미지 검색`, `이미지 합치기`.
- Removed 이미지 보정 actions: `해상도 높이기`, `이미지 업스케일 (사물)`.
- Visible 이미지 생성/확장 actions: `프롬프트 편집/생성`, `이미지 영역 확장`, `이미지 텍스트 추출`.
- Visible 공유/기타 actions: `프로토타입 링크 복사`.
- Visible 영상 actions: `AI 영상 생성`, `영상 GIF 변환`, `영상 APNG 변환`.

Manual testing rule: test the visible action changed in the current step first. Run `정수 픽셀 정렬 교정` only as a regression check when shared AI-correction routing, shared UI state, or plugin-side message locks changed. Do not ask the user to test hidden/debug-only actions.

#### Safe step order

1. Message boundary cleanup.
   - Remove or handle orphan UI-to-plugin messages one at a time.
   - Keep `figma.ui.onmessage` wrappers passing unknown messages through.
   - Manual test after this step: run one unrelated feature and one changed feature to confirm message routing still works.
2. AI correction UI source boundary.
   - Stop adding new duplicated controllers between `ui.html` and `ui-ai-correction.js`.
   - For edits that must ship immediately, change `ui.html` first, then mirror only the reusable source note in `ui-ai-correction.js`.
   - Manual test after this step: switch into the AI correction screen, change sub-tabs, and confirm buttons do not stay disabled or spin forever.
3. Observer consolidation.
   - Reduce repeated `data-ai-correction-tab` observers into a shared refresh dispatcher.
   - Do not observe attributes that the callback writes.
   - Manual test after this step: switch tabs repeatedly for 30 seconds and check that the plugin panel remains responsive.
4. Long-running scan/yield standardization.
   - Move chunked traversal/status patterns into shared helpers or copy the same small yield pattern into each high-risk feature before changing behavior.
   - Manual test after this step: run the changed feature on a large frame and confirm progress text changes before completion.
5. Generated bundle hygiene.
   - Edit source patch files and `ui.html`, rebuild, and verify `code.patched.js`.
   - Do not manually patch `code.patched.js` as the permanent fix.
   - Manual test after this step: reload the local Figma plugin from `manifest.json` and confirm the changed behavior appears after rebuild.

#### Required checks for every stability step

```powershell
.\build-patched-main.ps1
node verify-figma-runtime-syntax.js
node verify-message-handler-pass-through.js
node verify-ui-runtime-message-types.js
node verify-ui-source-boundary.js
node verify-externalized-ui.js code.patched.js
node -c code.patched.js
```

`verify-ui-source-boundary.js` includes the browser-script parse check for `ui.html` inline scripts and both bundled UI modules. It rejects external script URLs and stale embedded source. When source patch files change, run `node -c` for every edited patch file before rebuilding.

#### Step log

- 2026-05-19 step 1: handled the then-active Figma URL shortener UI error bridge.
  - Reason: the UI could send a shortener error report, but the plugin runtime had no matching handler.
  - Scope: added a narrow message branch for the shortener path. The shortener feature was later retired; `프로토타입 링크 복사` now uses `copy-prototype-link.js`.
  - Verification: build/runtime syntax checks and `ui.html` inline script parse passed at the time.
  - Follow-up: the remaining design-assist orphan candidates were retired in step 2.
- 2026-05-19 step 2: retired the remaining Design Assist UI-to-plugin sends in `ui.html`.
  - Reason: Design Assist is not used, and its disabled script still contained unreachable message sends that made routing audits noisy.
  - Scope: kept the disabled `window.__PIGER_AI_DESIGN_ASSIST__` stub for callers, but removed the three plugin message sends from the inactive branch.
  - Verification: `ui.html` inline script parse, `build-patched-main.ps1`, `verify-figma-runtime-syntax.js`, `verify-externalized-ui.js code.patched.js`, `node -c code.patched.js`, and the UI-to-runtime message audit passed with zero orphan messages.
  - Follow-up: next stability step should target repeated `data-ai-correction-tab` observers.
- 2026-05-19 step 3: introduced `window.__PIGER_AI_CORRECTION_TAB_WATCHER__` in `ui.html` and moved the first AI correction tab refresh callbacks onto it.
  - Reason: several modules created independent `MutationObserver`s for the same `data-ai-correction-tab` attribute.
  - Scope: migrated the active typo audit, typo fix, pixel-perfect, and pixel-perfect-clear refresh callbacks to the shared watcher. Each block keeps a local observer fallback for safety if the shared watcher is unavailable.
  - Verification: `ui.html` inline script parse, `node -c ui-ai-correction.js`, `build-patched-main.ps1`, `verify-figma-runtime-syntax.js`, `verify-externalized-ui.js code.patched.js`, and `node -c code.patched.js` passed.
  - Follow-up: migrate the remaining active tab observers, especially translate and typo clear, after Figma smoke testing.
- 2026-05-19 step 4: migrated the remaining active AI correction tab refresh callbacks.
  - Reason: translate and typo-clear still created their own `data-ai-correction-tab` observers after step 3.
  - Scope: moved translate, translate fallback, and typo-clear refresh callbacks to `window.__PIGER_AI_CORRECTION_TAB_WATCHER__`. Mirrored the typo audit/fix source blocks in `ui-ai-correction.js` so the source notes do not drift further.
  - Verification: `ui.html` inline script parse, `node -c ui-ai-correction.js`, `build-patched-main.ps1`, `verify-figma-runtime-syntax.js`, `verify-externalized-ui.js code.patched.js`, and `node -c code.patched.js` passed.
  - Follow-up: remaining `data-ai-correction-tab` observer text should be either inactive/commented legacy code or local fallback branches guarded by the shared watcher.
- 2026-06-11 follow-up: guarded active AI correction tab observers with verifier coverage.
  - Reason: the retired/hidden Design Assist UI still created its own active `data-ai-correction-tab` observer.
  - Scope: moved Design Assist refresh onto `window.__PIGER_AI_CORRECTION_TAB_WATCHER__` with the same local fallback pattern, and tightened `verify-ui-source-boundary.js` so active tab observers must be either the shared watcher definition or a guarded fallback.
  - Verification: `verify-ui-source-boundary.js` now reports the active shared watcher/fallback counts.
- 2026-05-19 step 5: added cooperative yielding to the read-only design-read tree scan.
  - Reason: `ai-design-read.js` scans every selected descendant synchronously before optional AI enrichment.
  - Scope: made `analyzeCurrentSelection()` async, yielded every 80 scanned nodes, and posted scan progress every 240 nodes without changing the analysis result schema.
  - Verification: `node -c ai-design-read.js`, `verify-figma-runtime-syntax.js ai-design-read.js`, `build-patched-main.ps1`, `verify-figma-runtime-syntax.js`, `verify-externalized-ui.js code.patched.js`, `node -c code.patched.js`, and `ui.html` inline script parse passed.
  - Later audit: the file is inactive legacy source and is not bundled by `build-patched-main.ps1`; this change is retained as source hygiene only.
  - Follow-up: do not ask for a Figma manual test for this inactive file unless the feature is deliberately revived.
- 2026-05-19 step 6: added cooperative yielding to the design-consistency tree scan.
  - Reason: `ai-design-consistency.js` uses the same selected-descendant scan for both diagnosis and annotation cleanup.
  - Scope: made `analyzeCurrentSelection()` async, yielded every 80 scanned nodes, and posted scan progress every 240 nodes while preserving the diagnosis result schema.
  - Verification: `node -c ai-design-consistency.js`, `verify-figma-runtime-syntax.js ai-design-consistency.js`, `build-patched-main.ps1`, `verify-figma-runtime-syntax.js`, `verify-externalized-ui.js code.patched.js`, `node -c code.patched.js`, and `ui.html` inline script parse passed.
  - Follow-up: if Figma smoke testing passes, apply the same pattern to the accessibility/design-read compatibility patch next.
- 2026-05-19 step 7: added cooperative yielding to the accessibility/design-read compatibility scan.
  - Reason: `ai-accessibility-diagnosis.js` also walks every selected descendant synchronously before accessibility summaries, annotations, and optional AI enrichment.
  - Scope: made `analyzeCurrentSelection()` async, yielded every 80 scanned nodes, and posted scan progress every 240 nodes while preserving the result schema, annotation flow, and fix plans.
  - Verification: `node -c ai-accessibility-diagnosis.js`, `verify-figma-runtime-syntax.js ai-accessibility-diagnosis.js`, `build-patched-main.ps1`, `verify-figma-runtime-syntax.js`, `verify-externalized-ui.js code.patched.js`, `node -c code.patched.js`, and `git diff --check` passed. `git diff --check` only reported existing CRLF conversion warnings.
  - Later audit: the visible UI hides `aiReadDesignButton`; this compatibility path should not be part of the normal manual smoke test.
  - Follow-up: after visible Figma smoke testing, inspect the remaining high-risk long operation in `ai-image-shared-bridge.js` because repeated `exportAsync` calls can still hold the runtime for large selections.
- 2026-05-20 step 8: removed the inactive `ai-design-read.js` build dependency.
  - Reason: the visible UI no longer exposes design read, and the build did not append `ai-design-read.js` to `code.patched.js`, but the script still required and syntax-verified the file.
  - Scope: removed the unused path variable, missing-file guard, and runtime syntax verifier entry from `build-patched-main.ps1`. Runtime behavior and the generated bundle source list are otherwise unchanged.
  - Manual test: reload the plugin and run the visible `정수 픽셀 정렬 교정` flow only; there is no design-read/accessibility button to test.
- 2026-05-20 step 9: guarded the visible image-merge export/apply path.
  - Reason: `runImageMerge()` uses `exportAsync` and applies a generated image layer, but it did not share the plugin-side image task locks used by the other image tools.
  - Scope: block image merge while another image task is preparing/applying, mark the composite apply lock while merge runs, and yield during large temporary-clone setup every 8 cloned layers.
  - Manual test: reload the plugin, run `정수 픽셀 정렬 교정` once, then optionally test `이미지 합치기` on a small 2-3 layer selection. Do not stress-test large image selections yet.
- 2026-05-20 step 10: added cooperative yielding to the visible bounds-fit flow.
  - Reason: `이미지 보이는 영역 맞춤` recursively scans selected descendants and then applies target/container geometry changes.
  - Scope: yielded every 32 scanned nodes during bounds-fit plan collection and every 8 target/container applications. Result geometry, crop analysis, and UI payload shape are unchanged.
  - Manual test: reload the plugin, run `정수 픽셀 정렬 교정`, then optionally run `이미지 보이는 영역 맞춤` on one simple image layer. Avoid large nested frames until this small smoke test passes.
- 2026-05-20 step 11: documented the active visible menu map.
  - Reason: previous stability steps mixed source-level risks with user-visible manual tests, which caused hidden/debug-only features to appear in test instructions.
  - Scope: added the active menu map and manual testing rule above. No runtime code changed.
  - Manual test: none required; use the map to choose tests for the next code-changing step.
- 2026-05-20 step 12: added cooperative yielding to the visible original-size-fit flow.
  - Reason: `원본 크기 맞춤` recursively scans selected descendants for image fills, then applies resize/fill-reset changes to each eligible image layer.
  - Scope: yielded every 32 scanned nodes during original-size target collection and every 8 target applications. Image-size lookup, fill reset, resize math, and UI payload shape are unchanged.
  - Manual test: reload the plugin and run `원본 크기 맞춤` on one simple image layer. `정수 픽셀 정렬 교정` is not required for this step.

- 2026-05-20 step 13: added cooperative yielding to the visible original-image-download flow.
  - Reason: `원본 이미지 저장` recursively scans selected descendants for IMAGE fills/strokes, then reads each unique original image byte stream.
  - Scope: made selection collection async, yielded every 64 scanned nodes, and yielded every 4 image byte reads. Result/file payloads and the download modal behavior are unchanged.
  - Manual test: reload the plugin and run `원본 이미지 저장` on one simple image layer. If the browser blocks multiple downloads, use a single-image selection for this smoke test.

- 2026-05-20 step 14: added cooperative yielding to the shared visible AI image source/apply path used by `선명도 보정`.
  - Reason: `선명도 보정` requests an image source through the shared upscale pipeline, which recursively scans selected descendants for the first IMAGE fill and repeated usages before local sharpening.
  - Scope: made the shared image-fill source collector async, yielded every 64 scanned nodes, awaited the collector from reference-search fallback, and yielded every 8 fill replacements when applying the sharpened result. UI payloads and local sharpening math are unchanged.
  - Manual test: reload the plugin and run `선명도 보정` on one simple image layer. Choose the default preset/level and confirm the image updates and the button returns to normal. `정수 픽셀 정렬 교정` is not required for this step.

- 2026-05-20 step 15: added cooperative yielding to the visible auto-tone statistics pass.
  - Reason: `색감 자동 보정` already yielded while creating adjusted pixels, but its initial histogram/neutral-color analysis still scanned every pixel synchronously.
  - Scope: made `analyzeAutoToneStats()` async, yielded through the existing image-processing turn helper while scanning rows, and passed the active cancel signal into that analysis. Auto-tone presets, pixel math, and plugin payloads are unchanged.
  - Manual test: reload the plugin and run `색감 자동 보정` on one simple image layer. Choose the default/natural preset and confirm the image updates and the button returns to normal.

- 2026-05-20 step 16: time-boxed the visible color-extract external palette lookups.
  - Reason: `색상 추출` waited for Adobe/ColorHunt trend feeds before handing the exported image to the UI, and the V2 UI could also wait on Adobe thumbnail palette hydration before applying the palette.
  - Scope: added a 4.5s plugin-side dataset fallback to cached/local palette data, added a 3s Adobe thumbnail fetch timeout, and added a 3.5s UI-side Adobe trend-guide fallback. Local image palette extraction, AI analysis, and palette node creation are unchanged.
  - Manual test: reload the plugin and run `색상 추출` on one simple image or frame. It should create the palette group and return the button to normal even if external trend sources are slow.

- 2026-05-20 step 17: added cooperative yielding to the reference-search text fallback scan.
  - Reason: `참고 이미지 검색` normally uses the shared image-source path, but when it falls back to text it could recursively scan a large selected frame synchronously to find text snippets.
  - Scope: changed `collectReferenceTextFromNodes()` to async iterative traversal, yielded every 64 scanned nodes, and awaited the same helper from the prompt-draft fallback path that shares it. Search query generation, image-source export, and external page opening are unchanged.
  - Manual test: reload the plugin and run `참고 이미지 검색` on one simple image or text layer. Confirm the query modal opens, then choose one query and confirm the button returns to normal after opening the reference search pages.

- 2026-05-20 step 18: added cooperative yielding to the visible image-merge bounds and mask scan.
  - Reason: `이미지 합치기` had task locks and clone-yielding from step 9, but its export preparation still synchronously scanned mask containers and child bounds before export.
  - Scope: made image-merge export selection resolution, mask-child checks, child-bounds union scans, and the final mask-stack placement check yield every 64 scanned nodes. Export settings, clone creation, PNG export, and result placement behavior are unchanged.
  - Manual test: reload the plugin and run `이미지 합치기` on a small 2-3 layer selection. Confirm the merged image layer appears, originals remain, and the button returns to normal.

- 2026-05-20 step 19: time-boxed the visible image-extend source export path.
  - Reason: `이미지 영역 확장` prepares its source by exporting the selected image/reference layer, and a slow or stuck `exportAsync` could leave the UI spinner waiting indefinitely.
  - Scope: added a 30s timeout around image-extend reference export, direct source export, and cropped preview export, plus one yield after creating the temporary cropped preview clone. Prompt generation/export behavior is unchanged in this step.
  - Manual test: reload the plugin and run `이미지 영역 확장` on one simple image layer. Use a small expand amount/prompt, confirm the source modal/generation flow starts normally, and after applying confirm the new extended image layer appears and the button returns to normal.

- 2026-05-20 step 20: time-boxed the visible upscale source export/read path.
  - Reason: `해상도 높이기` uses the shared AI image source pipeline, and source PNG export or original image byte reads could wait indefinitely before the UI receives a source-ready/error response.
  - Scope: added a 30s timeout around rendered source export and original IMAGE byte reads in `buildUpscaleImageSource()`. Selection scan yielding and apply yielding remain from step 14; prompt-edit exports are unchanged in this step.
  - Manual test: reload the plugin and run `해상도 높이기` on one simple image layer. Confirm the upscale flow starts, the result applies back to the image fill, and the button returns to normal.

- 2026-05-20 step 21: stabilized the visible image-text extraction source/apply path.
  - Reason: `이미지 텍스트 추출` exports the selected layer for OCR and can later create many editable text layers from OCR lines; both could keep the plugin busy without periodic release.
  - Scope: added a 30s timeout around text-overlay source export and yielded every 8 OCR text lines while creating editable text layers. OCR prompts, UI parsing, and fallback reference-search behavior are unchanged.
  - Manual test: reload the plugin and run `이미지 텍스트 추출` on one simple image that contains a small amount of text. Confirm the OCR modal/result appears; if it offers editable text creation, apply it and confirm a text-overlay group is created and the button returns to normal.

- 2026-05-20 step 22: time-boxed the visible prompt edit/generation source exports.
  - Reason: `프롬프트 편집/생성` can export a selected frame/shape/image before prompt analysis, and those exports had the same stuck-wait risk as the image tools.
  - Scope: added a separate 30s prompt-export timeout for visual prompt draft export, container prompt export, shape source export, and placeholder shape export. Also separated the prompt timeout labels from the text-overlay timeout so future source audits do not confuse the two visible actions.
  - Manual test: reload the plugin and run `프롬프트 편집/생성` on one simple image or shape layer. Confirm the prompt draft modal/result appears; if you apply a generated image, confirm it places/applies and the button returns to normal.

- 2026-05-20 step 23: added a UI watchdog for prompt edit/generation provider requests.
  - Reason: the manual test showed `프롬프트 편집/생성` could keep showing `OpenAI 편집 중...` indefinitely after the source was prepared, meaning the OpenAI/Gemini image edit request had no UI-side timeout.
  - Scope: added an optional `requestTimeoutMs` watchdog to the shared image controller and enabled it for `프롬프트 편집/생성` at 75s. When it fires, it aborts the active request, clears the button/peer disabled state and toast, and reports a retryable timeout message. Source export timeouts from step 22 are unchanged.
  - Manual test: reload the plugin and run `프롬프트 편집/생성` on the same small image. If OpenAI responds, the result should apply normally; if it stalls, the button should recover with an error instead of spinning forever.

- 2026-05-20 step 24: reduced the active prompt edit/generation OpenAI request weight.
  - Reason: the step 23 manual test no longer spun forever, but the provider request timed out at 75s. That points to the OpenAI image edit call itself being too heavy for the current selected image/output settings.
  - Scope: added per-request OpenAI image quality/input-fidelity overrides to the shared image request path. `Prompt edit/generation` now prepares smaller 1K/2K inputs and sends 1K/2K OpenAI edit requests with medium quality and default input fidelity; 4K keeps high quality but uses a lower source-prep cap than before. Other visible image tools keep their existing OpenAI defaults unless they explicitly pass the new flags.
  - Manual test: reload the plugin and run `Prompt edit/generation` on the same small image. Choose `OpenAI` and `1K` first. Confirm it either returns a generated result/applies normally, or still recovers with the timeout toast instead of leaving the button spinning.

- 2026-05-20 step 25: added a provider-level OpenAI timeout and fallback path for prompt edit/generation.
  - Reason: the step 24 manual test still reached the 75s UI watchdog, so the OpenAI fetch itself needs a shorter boundary instead of letting the whole controller wait.
  - Scope: added `openAiRequestTimeoutMs` support to the shared OpenAI image request helper. `Prompt edit/generation` now uses a 45s OpenAI provider timeout, allows provider fallback after a picked OpenAI request fails, increases the outer UI watchdog to 120s for fallback room, and prepares even smaller reference inputs for 1K/2K/4K prompt-edit requests.
  - Manual test: reload the plugin and run `Prompt edit/generation` on the same image with `1K`. Choose `OpenAI`. Expected behavior: OpenAI returns normally, or after about 45s the button changes to Gemini if a Gemini key exists, or shows the new 45s OpenAI timeout message if no fallback is available. The old 75s OpenAI timeout toast should not appear.

- 2026-05-20 step 26: extended prompt edit/generation OpenAI timeout to 3 minutes.
  - Reason: the 45s provider timeout was too aggressive for real OpenAI image edit latency.
  - Scope: changed the prompt edit/generation OpenAI provider timeout from 45s to 180s and raised the outer UI watchdog from 120s to 240s so a slow OpenAI request and optional Gemini fallback have room to finish.
  - Manual test: reload the plugin and run `Prompt edit/generation` on the same image with `1K`. Choose `OpenAI`. Expected behavior: OpenAI can wait up to about 3 minutes; if it still fails and Gemini is configured, the UI should switch to Gemini before the 4-minute outer watchdog.

- 2026-05-20 step 27: guarded visible video GIF/APNG conversion worker waits.
  - Reason: `영상 GIF 변환` and `영상 APNG 변환` use background encoder workers, but each worker request could wait forever if a worker failed to reply during start, frame, or finish.
  - Scope: added a 60s timeout to each GIF/APNG worker request, kept timeout errors from falling back to the heavier main-thread encoder, and yielded once per frame in main-thread GIF/APNG fallback loops. Video loading, seek, paint, frame counts, and output formats are unchanged.
  - Manual test: reload the plugin and run `영상 GIF 변환` on one short local MP4/WebM. Confirm a GIF downloads and both video buttons return to normal. Then optionally run `영상 APNG 변환` on the same short file and confirm an APNG PNG downloads.

- 2026-05-20 step 28: bounded the visible AI video generation waits.
  - Reason: `AI 영상 생성` can legitimately poll for a long render, but source preparation and individual OpenAI network calls should not leave the button spinning forever.
  - Scope: added a 45s UI watchdog while waiting for the selected-image source, added fetch-level timeouts for OpenAI video job creation (2 minutes), status checks (60s each), and MP4 download (3 minutes). The 15-minute total render polling window, prompt, Sora model, and output download behavior are unchanged.
  - Manual test: reload the plugin, select one simple image/frame, and run `AI 영상 생성`. Confirm the button moves from source prep to OpenAI video status text. A full success can take several minutes; for this smoke test, it is enough to confirm it does not get stuck on source prep and can be canceled with the toast cancel button.

- 2026-05-20 step 29: bounded the visible text-translation AI/apply path.
  - Reason: `텍스트 번역` sends AI translation requests in chunks and then applies translated text back into Figma text nodes. A slow AI chunk or a large font/text apply pass should not leave the translate button spinning forever.
  - Scope: added a 3-minute timeout around each AI translation chunk request and added cooperative yielding while loading fonts and applying translated text. Translation prompts, chunk sizes, translation memory, preview/apply behavior, and text-safety checks are unchanged.
  - Manual test: reload the plugin, select a small frame or group with 2-3 text layers, and run `텍스트 번역`. Choose one target language. Confirm the translation finishes or reports a clear timeout, and the button returns to normal. If a preview/apply step appears, apply one or two suggestions and confirm the text updates.

- 2026-05-21 step 30: bounded the visible text-highlight probe export.
  - Reason: `텍스트 하이라이트` measures selected text bounds by exporting a temporary measurement probe as PNG before asking the UI to read alpha bounds. The UI alpha measurement already has a timeout, but the probe PNG export itself could still wait too long.
  - Scope: added a 15s timeout around the text-highlight measurement probe `exportAsync`. If that probe export is slow, the measurement path falls back through the existing empty-bounds/fallback logic instead of leaving the highlight action waiting indefinitely. Highlight geometry math, colors, box/line/strike modes, and UI controls are unchanged.
  - Manual test: reload the plugin, drag-select a short text range inside one text layer, run `텍스트 하이라이트`, keep the default box mode, and apply. Confirm a highlight layer/group appears behind the selected text and the button returns to normal. Then optionally test line or strike mode on the same short range.

- 2026-05-21 step 31: added cooperative yielding to the visible text-line-height adjustment path.
  - Reason: `텍스트 행간 조정` can scan a large selected frame, load fonts for many text nodes, inspect long text character-by-character, and apply line-height ranges in one run. Those loops should not monopolize the Figma plugin runtime.
  - Scope: made text-node collection, dominant-script detection, typography-run building, font loading, and line-height application yield periodically. Added a font-load promise cache so repeated fonts across selected text nodes are not loaded over and over. The line-height target rules and UI result shape are unchanged.
  - Manual test: reload the plugin, select one simple text layer or a small group with 2-3 text layers, and run `텍스트 행간 조정`. Confirm the line height changes/readability adjusts and the button returns to normal. A large-frame stress test is not required for this step.

- 2026-05-21 step 32: stabilized the visible direct typo-fix path.
  - Reason: `오타 직접 수정` shares typo candidate generation with `오타 검수`, then directly loads fonts and replaces `node.characters`. Large selections or a slow AI typo review should not keep the fix button busy indefinitely.
  - Scope: added a 3-minute timeout around the AI typo-review request, added cooperative yielding while collecting text nodes, building local/AI typo candidates, merging issue lists, loading/applying direct text fixes, and kept local-rule fallback behavior when AI is unavailable or slow. Typo correction policy, protected-term checks, annotation behavior, and result payloads are unchanged.
  - Manual test: reload the plugin, select one small text layer containing an obvious typo, and run `오타 직접 수정`. Confirm the typo is corrected or a clear skipped/fallback result appears, and the button returns to normal. Do not use a large frame for this smoke test.

- 2026-05-21 step 33: added cooperative yielding to the visible typo-annotation clear path.
  - Reason: `오타 주석 삭제` scans selected text nodes, reads each node's annotations, filters PIGER-managed typo annotations, and writes the remaining annotations back. On large selections this annotation cleanup loop can monopolize the runtime.
  - Scope: reused the yielding text-node collector for the clear flow and made the shared annotation apply/clear helper yield while indexing nodes, preparing issue buckets, and writing annotations. Annotation category matching, legacy-prefix cleanup, and result payloads are unchanged.
  - Manual test: reload the plugin, select a small text layer or group that has an AI typo annotation from `오타 검수`/`오타 직접 수정`, and run `오타 주석 삭제`. Confirm the typo annotation is removed and the button returns to normal. If no annotation exists, confirm it reports zero removed and still returns to normal.

- 2026-05-21 step 34: added cooperative yielding to the visible button-size auto-fit path.
  - Reason: `버튼 사이즈 자동 맞춤` scans selected descendants twice, compares every text node against candidate button boxes, loads fonts, and can inspect long text character-by-character for uniform font size. Large selections should not monopolize the plugin runtime.
  - Scope: changed descendant collection to iterative yielding scans, yielded while fitting each text node, yielded during text-to-box matching and long font-size scans, added a font-load promise cache, and made button padding scale from both font size and visible text height so scaled/large button labels do not become too tight. Pairing rules, created/resized result payloads, and geometry behavior are otherwise unchanged.
  - Manual test: reload the plugin, select one simple text layer inside or over a button rectangle, and run `버튼 사이즈 자동 맞춤`. Confirm the existing rectangle resizes or a button box is created behind the text with comfortable button padding, and the button returns to normal. Do not use a large frame for this smoke test.

- 2026-05-21 step 35: changed image extend apply to preserve the original layer by default.
  - Reason: `이미지 영역 확장` said it preserves the original, but the runtime normalized every output mode to `use_ai_only`, so applying an extension inserted the AI result and hid the selected source layer. That made vertical originals look replaced by a wide generated layer instead of leaving the source intact.
  - Scope: added a `preserve_original` output mode as the default UI/runtime mode, bumped the image-extend modal storage key so old `use_ai_only` preference does not silently keep replacing originals, removed the unused expansion-mask apply path, and changed the default apply path to insert one new extended image layer below the source layer without hiding, resizing, or grouping the original. The explicit `AI 결과만 사용` mode still keeps the previous replace-style behavior.
  - Manual test: reload the plugin, select one image layer, run `이미지 영역 확장`, keep `원본 보존 + 확장 레이어`, and generate/apply a small side expansion. Confirm the original layer remains visible and unchanged above a new `... / extended layer` result, and the button returns to normal. Then optionally choose `AI 결과만 사용` once to confirm the old replace behavior is still available.

- 2026-05-21 step 36: bounded the visible image-upscale provider wait path.
  - Reason: `해상도 높이기` already had a 30s source export/read boundary, but the later auto-classification and provider upscale requests could still wait without a feature-level watchdog. That can leave the button/toast spinning after the image source is ready.
  - Scope: added a 45s timeout around OpenAI/Gemini subject classification fetches, added a 5-minute controller watchdog to the visible `해상도 높이기` button, and passed a 3-minute OpenAI image upscale timeout through the shared request path. Source export, output-size choices, prompts, provider picker behavior, fill replacement, and local sharpening behavior are unchanged.
  - Manual test: reload the plugin, select one simple image layer, run `해상도 높이기`, choose `OpenAI`, and pick `1K` or `원본 유지` if offered. Confirm it moves through classification/upscale/apply, replaces the image fill, and the button returns to normal. If OpenAI is slow, it should stop around 3 minutes or the whole run should stop by 5 minutes instead of spinning indefinitely.

- 2026-06-11 follow-up: removed the direct image-upscale UI controllers.
  - Reason: the current direct upscale UI is removed and will be redesigned later.
  - Scope: deleted `해상도 높이기` and `이미지 업스케일 (사물)` UI entries, removed those actions from AI API gating maps, and deleted the active plus legacy upscale UI controller scripts. Kept the shared source/apply bridge bundled because it still provides behavior used by other visible image tools.
  - Manual test: no direct upscale test. Regression-check one visible shared-image action such as `이미지 영역 확장` or `프롬프트 편집/생성` after reload.
- 2026-06-11 follow-up: renamed the shared image bridge source.
  - Reason: `ai-image-upscale.js` looked like a removed direct-upscale feature file even though it is still a shared source/apply bridge.
  - Scope: renamed the source to `ai-image-shared-bridge.js` and updated build plus verifier file lists. Existing `ai-image-upscale-*` message names remain for runtime compatibility.

1. Edit `ui.html` for UI-only changes.
   - Keep `편집하기` screen markup and styles in `ui.html`.
   - Keep `편집하기` feature logic in `ui-ai-correction.js` so Make/Import behavior stays isolated.
2. Edit `code.js` or a source-of-truth patch file only when main/plugin behavior changes.
   - Export-only routing/normalization changes should go to `psd-export-boundary.js`.
   - SVG import runtime changes should go to `psd-import-text-fix.js`.
   - Original image download runtime changes should go to `original-image-download.js`.
   - AI settings persistence changes should go to `ai-settings-storage.js`.
3. Run `build-patched-main.ps1` after logic or patch changes.
   - This now refreshes the inline PDF.js asset block in `ui.html` before the rest of the build.
   - It also fails fast if `ui.html` still references `run-original-image-download` while `original-image-download.js` is missing.
4. Re-run the verification scripts before loading in Figma:
   - `node verify-externalized-ui.js code.patched.js`
   - `node verify-text-import-guard.js`
   - `node verify-text-export-guard.js`
   - `node verify-text-highlight-bounds.js`
   - `node verify-psd-export-boundary.js`
   - `node verify-figma-runtime-syntax.js`
   - `node verify-message-handler-pass-through.js`
   - `node verify-ui-runtime-message-types.js`
   - `node verify-ui-source-boundary.js`
   - `node -c code.patched.js`
5. Load `manifest.json` as the local plugin entry in Figma.

## Important Rules

- `ui.html` is the live UI source. Do not treat embedded HTML inside a bundle as canonical.
- PDF-backed `AI`, `EPS`, and `PDF` import behavior currently lives in `ui.html`.
  - `pdf-compatible-ai`, `ai-pdf-wrapper`, `eps-pdf-wrapper`, and native `pdf` files try SVG conversion first.
  - `eps-postscript` and `eps-preview-tiff` now run through Ghostscript WASM to create a temporary PDF before reusing the SVG conversion path.
  - `eps-preview-tiff` bitmap fallback now rasterizes the Ghostscript/PDF result first, and only drops to the embedded TIFF preview if that raster step fails.
  - `ai-preview-tiff` still stays on the bitmap fallback path.
  - `AI` / `EPS` inspection scans beyond the first header chunk so embedded PDF wrappers near the file tail are still discoverable.
- `code.patched.js` is the runtime bundle that Figma actually runs from `manifest.json`.
- Keep import-only runtime fixes in `psd-import-text-fix.js` and export-only runtime fixes in `psd-export-boundary.js`.
- Keep original-image-download runtime fixes in `original-image-download.js` instead of relying on a leftover block inside `code.patched.js`.
- If a UI edit does not show up, externalize the bundle again:
  - `node externalize-embedded-ui.js code.patched.js`
  - optionally `node externalize-embedded-ui.js code.js`
- Avoid patching generated `code.patched.js` directly when the same rule already has a source file or contract.

## Figma Runtime Syntax Guard

Figma can reject newer-looking plugin-side syntax even when local Node syntax checks pass. We hit real runtime failures during a `Local fonts` / agent flow with:

- `Syntax error on line 3179: Unexpected token ...`
- failing pattern: object spread inside plugin-side patch code such as `{ ...payload }`
- `Syntax error on line 4405: Unexpected token ?`
- failing pattern: nullish coalescing inside plugin-side patch code such as `severityOrder[level] ?? 3`

Treat source-of-truth patch files as conservative-runtime JavaScript, especially anything that gets appended into `code.patched.js`.

### Do not generate these patterns in plugin-side patches

- object spread:
  - `const body = { ...payload, status: "done" }`
  - `return { ...entry, fill }`
- nullish coalescing:
  - `const rank = severityOrder[level] ?? 99`
- optional chaining:
  - `const status = result?.status`
- dynamic spread into helpers when a simple loop/reducer works:
  - `Math.min(...values)`
  - `Math.max(...values)`

### Prefer these safer patterns

- object merge:
  - `const body = Object.assign({}, payload, { status: "done" })`
- object clone + extra fields:
  - `return Object.assign({}, entry, { fill: fillValue })`
- min/max over dynamic arrays:
  - `values.reduce((smallest, value) => (value < smallest ? value : smallest), values[0])`

### Code generation rule

When adding or regenerating plugin-side code in files such as `ai-*.js`, `delete-hidden-layers.js`, or other patches that are injected into `code.patched.js`:

- avoid raw object spread in new code
- avoid `??` and `?.` in new plugin-side patch code
- prefer `Object.assign`, explicit loops, fallback variables, and reducers
- fix the source patch file first, then rebuild
- do not rely on `code.patched.js` manual edits as the permanent fix

### Current protection in this repo

- `build-patched-main.ps1` now runs `verify-figma-runtime-syntax.js` before bundle assembly, so source patch files fail fast if they contain blocked runtime syntax.
- `build-patched-main.ps1` also runs `node -c code.patched.js` after assembly so the generated runtime bundle must still parse cleanly.
- `verify-figma-runtime-syntax.js` is intentionally focused on source patch files and currently blocks:
  - object spread in object literals
  - nullish coalescing `??`
  - optional chaining `?.`

### Required verification after patch changes

1. Run syntax checks for every edited source patch file with `node -c`.
2. Rebuild the runtime bundle:
   - `powershell -ExecutionPolicy Bypass -File .\build-patched-main.ps1`
   - this now includes the runtime syntax guard automatically
3. Re-run the existing verification scripts:
   - `node verify-externalized-ui.js code.patched.js`
   - `node verify-text-import-guard.js`
   - `node verify-text-export-guard.js`
   - `node verify-psd-export-boundary.js`
   - `node verify-figma-runtime-syntax.js`
   - `node -c code.patched.js`
4. If the change added or touched plugin-side generated logic, scan the patched bundle for risky spread patterns before loading Figma:
   - `rg -n -F "...payload" code.patched.js`
   - `rg -n -F "??" code.patched.js`
   - `rg -n -F "?." code.patched.js`
   - `rg -n "\\.\\.\\." . -g "ai-*.js" -g "delete-hidden-layers.js" -g "code.patched.js"`
5. Reload the local plugin in Figma and test the exact button/flow that changed.

If a future generated patch needs a newer syntax feature, assume it is unsafe until it has been verified in the local Figma runtime, not just in Node.

## 2026-04-24 Text Highlight Work Log

오늘 작업의 중심은 `텍스트 하이라이트` 기능이었다. 목표는 드래그한 텍스트 범위만 정확히 하이라이트하고, Figma 오토레이아웃 안에서도 두 번째 적용부터 레이아웃이 깨지지 않게 만드는 것이다.

### Main Files

- `ai-typo-audit.js`
  - Plugin runtime source of truth for text highlight measurement, shape creation, grouping, and auto-layout container handling.
- `ui.html`
  - Text highlight modal UI, preview, saved settings, color/number inputs, and UI-side PNG alpha measurement.
- `code.patched.js`
  - Generated runtime bundle used by `manifest.json`.
  - Do not edit this directly for permanent fixes. Rebuild from source files.

### UI Changes

- Simplified the text highlight modal so the selected text preview shows only the applied preview chip.
- Changed the visible `취소선형` label to `박스형`.
  - Internally this still uses highlight mode `strike`.
- Added local setting persistence through `localStorage`.
  - Storage key: `piger:ai-text-highlight-settings:v1`
  - Saved fields:
    - `highlightColorHex`
    - `textColorHex`
    - `highlightMode`
    - `cornerRadius`
    - `decorationScale`
    - `lineDecorationScale`
    - `strikeCapRadius`
- Color inputs now accept hex values with or without `#`.
  - `F5FF74` becomes `#F5FF74`
  - `000000` becomes `#000000`
  - `FFF` becomes `#FFFFFF`
- Box/line thickness labels were clarified.
  - The visible label is `두께`.
  - Round/cap control defaults to `0`.
  - Box mode now shows a computed pixel hint next to thickness, for example `5(18PX)`, so the multiplier and actual generated shape height are not confused.

### Text Bounds And Glyph Fixes

- The selected text width is measured from Figma text underline geometry instead of the full text layout width.
- The plugin reads underline path data from text `fillGeometry` on a temporary clone.
  - This gives more reliable selected-range X bounds than relying on the text layer's full layout box.
- `setRangeTextDecorationSkipInk(..., false)` is used when measuring underline geometry so glyph descenders such as `p`, `q`, `j`, and `g` do not create skipped gaps.
- Box mode now combines underline-derived X bounds with glyph-aware Y bounds.
  - This keeps accurate selected text width while including descenders in the highlight height.
- The automatic box thickness recommendation was reduced from `fontSize * 1.08` to `fontSize`.
  - This keeps the box thinner while still covering glyph height.
- Y placement was adjusted to use the glyph/bottom target instead of pulling the box upward from the underline-derived top.
- Box mode now applies an extra visual-row tightening pass after row stabilization.
  - Large and very large fonts no longer use Figma's full line-box height as the filled highlight height.
  - The final rectangle height grows from the row center so center/right aligned selections do not look vertically pushed after padding or target-height normalization.
  - For very large fonts, do not use the normal full glyph floor blindly. In the 56px matrix case, `57px` was too short, but `66px` was too tall and sat too low. The huge-font bucket now shifts the baseline metrics upward and blends only halfway back from the compact height so the final box lands around a tighter glyph-covering height.
  - The 2026-05-18 matrix pass found a global lower-fill problem: 10/14/20/34/56px box highlights were all too tall at the bottom. Keep the bucketed visual-height trim, reduced descent ratio, and smaller vertical padding together when recalibrating; changing only one of them tends to make one size bucket look fixed while another drifts.
  - The follow-up micro pass should stay around 1px per bucket. In the edge-select matrix, the stable target region after user testing was approximately `10px=11-12`, `14px=15-16`, `20px=22`, `34px=36`, and `56px=57-58`.
  - When the height is close but `i` dots or upper glyphs peek out while lower fill remains visible, tune `getTextHighlightBoxVisualYCorrection()` before changing height. Large buckets generally need an upward nudge more than another height reduction.
- Center/right aligned partial selections reject direct measurements that are too narrow for the selected string.
  - This sends tiny-font cases through the left-layout fallback instead of accepting a clipped first word.
- Single-line partial selections now accept underline geometry directly when that geometry passes the width safety checks.
  - Do this before exact-selection reconstraining or estimated fallback, because underline geometry preserves the actual Figma X/width/Y while exact glyph measurement can shrink tiny 10px/14px left-aligned rows.
- Underline geometry must be filtered to the selected range's expected row before building box bounds.
  - Figma `fillGeometry` can include transparent glyph fragments that look like thin horizontal underline paths.
  - Prefer the geometry path whose chunks are all underline-thin before merging rows; in local MCP diagnostics this separated `path 0` glyphs from `path 1` underline strokes.
  - Keep the thin baseline candidates nearest the selected row's estimated underline Y, then keep the lowest baseline cluster for that row.
  - This prevents the 10px left-aligned edge-select case from accepting a tiny glyph fragment instead of the real underline width.
- Width safety is now grouped by text-size bucket and alignment bucket.
  - Size buckets: `micro <= 12px`, `small <= 16px`, `medium <= 28px`, `large <= 44px`, `huge > 44px`.
  - Center/right/justified selections use a slightly stricter minimum width ratio than left-aligned selections.
  - In the font-size matrix test, the old `14px` highlights measured about `0.64x` and old `10px` highlights about `0.895x` of the estimated selected text width, so both now fail the bucket check while `20px`, `34px`, and `56px` rows still pass.
- After the final exact-selection reconstrain, underwide single-line rows are checked one more time before returning.
  - If the row is too narrow for the selected text and no safe estimated fallback exists, show the safe-measurement error instead of drawing a misleading tiny highlight.
- Partial single-line selections now use a final estimated layout fallback before showing `Could not safely measure the selected text highlight range.`
  - This fallback uses the text node width, soft-line estimate, selected prefix width, font-size bucket, and left/center/right alignment bucket.
  - It is especially important for small center/right text where direct or left-clone measurement can be rejected as too narrow.
  - Soft-line estimation ignores trailing spaces when deciding whether the next word still fits on the line, so large text does not split `him feel deeper` too early just because of a following space.
  - The estimated fallback width is calibrated against Figma underline geometry from the font-size matrix: `micro/small/medium` use `0.948x` of the raw inline estimate, while `large/huge` use `0.98x`.
  - The micro bucket uses a stricter underwide threshold so old 10px selections that only captured the tail of the phrase are rejected and sent to fallback.
- Estimated fallback Y must include Figma `paragraphSpacing`.
  - The font-size matrix uses paragraph spacing on every center/right/left text sample (`6`, `7`, `8`, `12`, and `18px`), so `lineHeight * lineIndex` alone drifts vertically.
  - When paragraph spacing is present, keep the underline/glyph measured row center instead of snapping the row back to a simple line-height grid.
- Apply messages now treat `sourceText` as the final guard for the selected range.
  - If `preferLiveSelection` points at a live range whose text differs from the UI-confirmed `sourceText`, do not trust that live range.
  - If the explicit `start/end` slice differs from `sourceText`, re-anchor by finding the exact `sourceText` inside the same text node before measuring geometry.
  - This prevents small left-aligned rows from highlighting only the tail of a phrase when a stale range starts inside the selected text.

### Highlight Shape Behavior

- Line mode stays visually distinct from box mode.
  - Line thickness defaults thinner.
  - Line growth is anchored so it grows upward from the text baseline area rather than only downward.
- Box mode keeps the stronger filled-marker look.
- Generated highlight heights are rounded to integer pixels.
  - Example: a calculated `17.6` height becomes `18`.

### Grouping And Auto Layout

- Text highlights are grouped under `#high-light-text`.
- The group/container is marked with plugin data:
  - `piger:text-highlight-group`
  - `piger:text-highlight-text-node-id`
- In auto-layout parents, the text node is wrapped in a fixed-size frame named `#high-light-text`.
  - The frame uses `layoutMode = "NONE"`.
  - The frame has no fills or strokes.
  - Highlight rectangles are inserted behind the text.
- The first auto-layout wrap stores the container size in plugin data:
  - `piger:text-highlight-container-width`
  - `piger:text-highlight-container-height`
- On later highlight applications, the plugin reuses the stored container size instead of recomputing from `node.width` / `node.height`.
  - This is meant to prevent the second highlight from stretching the auto-layout frame to huge widths or near-zero widths.
- Existing broken `#high-light-text` containers may need to be deleted once before retesting, because old containers can already contain bad dimensions.

### Verification Commands Used

Run these after changing this feature:

```powershell
node --check ai-typo-audit.js
.\build-patched-main.ps1
node verify-figma-runtime-syntax.js ai-typo-audit.js code.patched.js
node verify-externalized-ui.js code.patched.js
```

When UI behavior changes, reload the local plugin in Figma after rebuilding.

### Codex Figma MCP Diagnostic Note

- Codex cannot click through the user's local Figma plugin UI directly, but it can use Figma MCP to duplicate a test frame and emulate the text-highlight measurement/rectangle creation logic on real canvas nodes.
- This is useful for direct visual and numeric checks after source changes: create a diagnostic duplicate, remove old `Text Highlight` rectangles, measure each target text range, insert generated rectangles, then inspect via screenshot and node geometry.
- The MCP text runtime can expose a smaller API surface than the local plugin runtime. For diagnostics, `getRangeAllFontNames` may be unavailable, so load `node.fontName` when it is a single font.
- MCP `fillGeometry` can include transparent glyph geometry together with underline geometry. Diagnostic scripts should isolate the thin underline path before converting it into highlight bounds.
- Historical comparison note: `piger_old/piger1.5` and `piger_old/piger1.7` do not contain this AI text-highlight box flow (`ai-text-highlight`, `selectedTextRange`, `fillGeometry`, source polling). Their matching highlight-related code is mostly native text decoration/import styling such as `setRangeTextDecoration`, where Figma owns the glyph metrics. Do not treat those versions as a direct geometry reference for the 2.0 rectangle-backed highlight box.

### Current Watch Points

- Re-test repeated highlights inside Figma auto-layout frames.
  - First apply should create the `#high-light-text` frame.
  - Second and later applies should reuse the stored frame size and should not resize to an extreme width/height.
- If layout still breaks, inspect the existing `#high-light-text` frame first.
  - Delete old broken containers before testing the latest build.
  - Check whether stored plugin data width/height is sane.
- Keep the selected-width logic based on underline `fillGeometry`; avoid returning to full text-layout width calculations.

## PSD Preview Compatibility

- Some exported PSD files can show a black or missing preview in Windows Explorer or macOS Finder/Quick Look even when the PSD itself opens correctly in Photoshop.
- The current safeguard keeps PSD preview data enabled for normal `psd-only` exports, not just bundle exports.
- `build-patched-main.ps1` now reapplies three UI-side PSD preview fixes when rebuilding:
  - include composite PNG bytes for `psd-only` export requests
  - write PSDs with `generateThumbnail: true`
  - paint a white matte behind the generated JPEG thumbnail to avoid transparent previews appearing black
- Source of truth:
  - runtime behavior lives in `ui.html`
  - rebuild-time patch rules live in `build-patched-main.ps1`
- If this regression comes back after a rebuild, first run `build-patched-main.ps1` again and verify `ui.html` still contains:
  - `includeCompositePng` for `psd-only`
  - `generateThumbnail:!0`
  - the white thumbnail matte fill before thumbnail draw

## PSD Photoshop Compatibility

- The Photoshop "unknown data" warning is separate from the "Update All Text Layers" prompt.
- If a new PSD opens with the unknown-data warning, inspect additional layer info keys before changing text metadata. Recent samples first pointed at shape preview metadata: `sn2P` was emitted when shape preview canvases set `usingAlignedRendering`; later samples still warned after `sn2P` was removed and only shape vector keys (`vscg`, `vmsk`, `vogk`, `vstk`, `iOpa`) remained on the background shape.
- The rebuild patch must keep generated `ui.html` shape preview handoff at `r&&(i.canvas=r)` and must not reintroduce `r&&(i.canvas=r,i.usingAlignedRendering=!0)`.
- Normal shape previews should be emitted as bitmap layers with `let V=N?ku(v,N,v.x,v.y):B1(v,r,i,null)`, so default exports do not carry the native vector shape metadata that triggers this warning in Photoshop.
- Vector previews are also forced through bitmap preview export with `forceBitmapVectorPreview:!0`; editable text metadata stays in the separate `TySh` layer block.
- `text-export-guard.contract.json` intentionally checks this even though the warning is not text-only, because the failure mode shows up during editable-text PSD QA.

## Version Bump Summary

- Folder target moved to `2.0`
- Plugin display name updated to `PIGER 2.0 - PSD-ready handoff`
- Local plugin ID replaced with `piger20-clean-local-20260325`
- README rewritten to match the clean 2.0 workspace
