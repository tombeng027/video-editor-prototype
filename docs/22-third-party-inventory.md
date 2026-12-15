# Local ZIP Third-Party Inventory and Release Blockers

[Back to index](./README.md) | [Release plan](./21-public-test-release-plan.md)

## Status and exact scope - 2026-12-01

**R3 remains open. This inventory is not distribution clearance or legal advice.**
It records a bounded examination of the existing local ZIP, not a vulnerability
audit, complete machine-readable SBOM or a license-by-license audit of Chromium.
The owner's manual acceptance does not resolve source/notice obligations.

### No-contact distribution review - 2026-12-15

This bounded review supersedes the supplier-request next step below, not the
release hold. Keep the local ZIP private. No supplier change, automatic download,
source-hosting commitment or outreach is approved.

- **abstract-logging 2.0.1:** the [pinned README](https://github.com/jsumners/abstract-logging/blob/80dfaef91ee87008f4ed2b6e78921d383bccd406/Readme.md#license)
  links the author's MIT text. Retain the reviewed snapshot and provenance.
  This is not independent confirmation of the exact notice; the reminder below stands.
- **Alternative Windows CLI supplier:** [FFmpeg-Builds](https://github.com/FFmpeg-Builds/FFmpeg-Builds/tree/0b392d468c422feddf541738819e53fcc5a857c4)
  publishes build scripts and [binary releases with checksums](https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/tag/latest).
  The [x264 recipe](https://github.com/FFmpeg-Builds/FFmpeg-Builds/blob/0b392d468c422feddf541738819e53fcc5a857c4/scripts.d/50-x264.sh)
  pins a source revision and excludes LGPL variants. Those variants lack the
  `libx264` encoder required by our exporter. The latest URL moves and daily
  retention is limited. Public recipes alone do not demonstrate complete,
  durable corresponding source for a particular binary. No replacement verified.
- **Fallback for review:** distributing no CLI executables and documenting
  separate user installation avoids shipping those two binaries. This requires
  changing packaged startup and validating tool compatibility. It does not
  address Electron's media DLL, application notices or other release gates.

### Development priority update - 2026-12-01

Owner decision: **pause release/compliance investigation and resume feature
development**. Keep this inventory, collected notices, pending confirmation
reminder and unresolved distribution gates; do not make supplier outreach or
further release research a prerequisite for local feature work.

An alternative was discussed: ship no CLI FFmpeg/ffprobe executables and instead
give users external installation instructions, discovery/location controls and
compatibility checks. **Recorded for later evaluation only, not approved for
implementation.** This could avoid our redistribution of those CLI binaries,
but adds user setup/version variability and does not resolve Electron's separate
media DLL or every other release obligation. No automatic download is approved.
The current packaged implementation still requires its bundled tools; no tool,
exporter, packaging or release-policy change was made.

Revisit the distribution approach before sharing a bundled downloadable build.
The supplier-request recommendation below is deferred, not the current work
queue. No source-hosting commitment, supplier contact or public release is
authorized by this priority change.

| Reviewed artifact | Value |
|---|---|
| Name | `VideoEditorAlpha-0.1.0-local-preview-win32-x64.zip` |
| Size | 236,182,405 bytes |
| SHA-256 | `3fa7fa306d9abf28f2a1503548ef315f2ea0c38b92792988e66f1a1a5c0fbde8` |
| Build state | Local/uncommitted; `0.1.0` is not an assigned public alpha version/tag |
| Changes in this pass | Documentation, prospective packaged read-me and source Help instructions; **reviewed ZIP not rebuilt or altered** |

Archive paths below are relative to its extracted root. The current build inputs
are [production staging](../apps/desktop/scripts/build-production.mjs),
[ZIP assembly](../apps/desktop/scripts/make-zip.mjs),
[Forge configuration](../apps/desktop/forge.config.mjs) and
[media provenance](../apps/desktop/scripts/media-tools.mjs).
Future rebuilt archives need their own identity, notice verification and evidence.

## 1. Binary and original-code inventory

| Component | Identified version / evidence | Materials already in this ZIP | Assessment |
|---|---|---|---|
| Original app/client/engine/workspace code | Runtime manifest `0.1.0`; compiled JS/static UI | `resources/app/LICENSE` (Apache-2.0) | Applies to original code, not the entire ZIP; contribution provenance remains an ongoing obligation |
| Electron runtime | `44.5.1`; packaged `version` and runtime version query | Root `LICENSE` (Electron MIT), `LICENSES.chromium.html` | Retained, not a completed audit of all bundled components |
| Chromium / V8 | `152.0.7977.130` / `15.2.124.28-electron.0`; packaged runtime query | Chromium aggregate notice file | Exact component/source obligations still need mapping |
| Node.js | `24.21.0`; packaged runtime query | Node.js notice found in Chromium aggregate | Embedded runtime, not a prerequisite installation; aggregate presence is not blanket clearance |
| Electron runtime assets | Root EXE, DLLs, PAKs, ICU/snapshot data and locale resources | Includes notices for DirectX Shader Compiler and other runtime components | Per-binary notice/redistribution/source mapping remains open |
| Electron's `ffmpeg.dll` | Bundled with Electron 44.5.1, **not** Gyan FFmpeg 9.0.2 | FFmpeg license discussion found in Chromium aggregate | Separate source/build/license review; do not infer its version/license configuration from the CLI tools |
| CLI `ffmpeg.exe` and `ffprobe.exe` | Gyan `9.0.2-essentials_build-www.gyan.dev`; version/configuration captures and hashes | `resources/media-tools/LICENSE`, `README.txt`, `provenance.json`, two `*.version.txt` files | Vendor GPLv3 designation; complete matching source/build materials and dependent-library notices not established |
| Application JS dependencies | Engine evidence and client candidates below | No complete application-dependency notice collection/trace | Blocked; Electron's aggregate is not automatically coverage for the app's package versions |

Forge, esbuild, TypeScript, pnpm and the development Vite server are build tools,
not shipped runtime installations. This does **not** exclude generated helper
code from notice analysis. The client includes a module-preload polyfill; Vite
8.3.2 (MIT) is a helper-source candidate to reconcile. The ZIP does not contain
the Python vision service, Ollama/models or ffplay.

## 2. JavaScript package inventory and evidence limits

The engine's unminified esbuild source-boundary comments identify **47 package
instances** below. Versions/license declarations were reconciled with their
installed package manifests. These declarations are evidence, not replacements
for original copyright/license/NOTICE texts. Both versions of repeated packages
must remain distinct when collecting materials. Unused-but-embedded code still
needs consideration.

| Engine package | Version | Declared license |
|---|---|---|
| @fastify/ajv-compiler | 4.0.6 | MIT |
| @fastify/cors | 11.3.0 | MIT |
| @fastify/error | 4.2.0 | MIT |
| @fastify/fast-json-stringify-compiler | 5.1.0 | MIT |
| @fastify/forwarded | 3.0.2 | MIT |
| @fastify/merge-json-schemas | 0.2.1 | MIT |
| @fastify/proxy-addr | 5.1.1 | MIT |
| @pinojs/redact | 0.4.0 | MIT |
| abstract-logging | 2.0.1 | MIT |
| ajv | 8.20.0 | MIT |
| ajv-formats | 3.0.1 | MIT |
| atomic-sleep | 1.0.0 | MIT |
| avvio | 9.3.0 | MIT |
| cookie | 1.1.1 | MIT |
| dequal | 2.0.3 | MIT |
| fast-decode-uri-component | 1.0.1 | MIT |
| fast-deep-equal | 3.1.3 | MIT |
| fast-json-stringify | 7.0.1 | MIT |
| fast-querystring | 1.1.2 | MIT |
| fast-uri | 3.1.8 | BSD-3-Clause |
| fast-uri | 4.2.1 | BSD-3-Clause |
| fastify | 5.12.5 | MIT |
| fastify-plugin | 6.0.0 | MIT |
| fastq | 1.20.3 | ISC |
| find-my-way | 9.9.0 | MIT |
| ipaddr.js | 2.5.0 | MIT |
| json-schema-ref-resolver | 3.0.0 | MIT |
| json-schema-traverse | 1.0.0 | MIT |
| light-my-request | 6.6.0 | BSD-3-Clause |
| on-exit-leak-free | 2.1.2 | MIT |
| pino | 10.4.0 | MIT |
| pino-std-serializers | 7.1.0 | MIT |
| process-warning | 5.1.0 | MIT |
| process-warning | 4.0.1 | MIT |
| quick-format-unescaped | 4.0.4 | MIT |
| ret | 0.5.0 | MIT |
| reusify | 1.1.0 | MIT |
| rfdc | 1.4.1 | MIT |
| safe-regex2 | 5.1.1 | MIT |
| safe-stable-stringify | 2.5.0 | MIT |
| secure-json-parse | 4.1.0 | BSD-3-Clause |
| semver | 7.8.5 | ISC |
| set-cookie-parser | 2.7.2 | MIT |
| sonic-boom | 4.2.1 | MIT |
| thread-stream | 4.2.0 | MIT |
| toad-cache | 3.7.4 | MIT |
| zod | 4.6.5 | MIT |

Root license files were found locally for 46 of these instances.
`abstract-logging@2.0.1` has no root license file: its `Readme.md` License section
links to an external MIT license page. Obtain authoritative, version-appropriate
copyright/full license material rather than inventing attribution.
Local availability does not mean these texts were copied into the reviewed ZIP.

The client dependency closure gives these **five third-party candidates**:

| Client package | Installed/locked version | License material to preserve |
|---|---|---|
| react | 19.3.0 | MIT and copyright text |
| react-dom | 19.3.0 | MIT and copyright text |
| scheduler | 0.28.0 | MIT and copyright text |
| lucide-react | 1.70.0 | Full LICENSE: ISC **and** MIT attribution for Feather-derived icons |
| zod | 4.6.5 | MIT and copyright text; also identified in engine |

Unlike the engine, the existing client build has no retained per-module build
trace. Its JS contains neither an `@license` nor a `Copyright` marker. Dependency
closure alone is not proof of exactly which modules/helpers/assets survived
bundling. Capture/reconcile client inputs in the next approved packaging pass,
then verify the complete texts against the actual rebuilt archive; do not claim
this candidate list is a complete client SBOM. No dependency installation,
application rebuild or repeated runtime test was performed to create this list.

### Application-notices follow-up - 2026-12-01

The owner subsequently approved application tracing/notices only, not FFmpeg or
Electron investigation. An **isolated analysis build** now records actual client
chunk-module inputs, source hashes and final written output hashes. Desktop and
engine evidence comes from esbuild metafiles, retaining conservative inputs
even where code is later tree-shaken. This is new source-build evidence, **not**
a reconstructed trace or new acceptance result for the historical ZIP above.
Neither that ZIP nor its existing production staging directory was changed.

Implemented in [client build configuration](../apps/client/vite.config.ts),
[production staging](../apps/desktop/scripts/build-production.mjs) and the
[notice collector](../apps/desktop/scripts/application-notices.mjs):

- Client: 114 input records (including the Vite module-preload and Rolldown
  runtime virtual modules), with three hashed outputs: HTML, CSS and JavaScript.
  Final bytes are read in `writeBundle`; hashing before final CSS processing
  was insufficient and was corrected during validation.
- Engine: 420 input records; the same 47 package locations listed above.
  Desktop/preload: seven original-code inputs and two outputs; no additional
  third-party JS package was identified there.
- **54 package locations** total: the 47 engine instances, four additional client
  packages (Zod is shared), and conservative helper candidates esbuild `0.28.2`,
  Vite `8.3.2` and Rolldown `1.2.12`. These helper packages are not shipped as
  installed runtime tools; their complete available notices are included
  conservatively for generated code. Package locations keep repeated versions
  separate; this is not a minimal surviving-code SBOM.
- `THIRD-PARTY-NOTICES.txt` collects original upstream texts without rewriting,
  including the complete Lucide ISC/Feather MIT text, Vite's aggregate license
  material and Rolldown's `THIRD-PARTY-LICENSE`.
  `APPLICATION-INPUTS.json` records package/version/use, source-relative
  locations, text hashes, input/output evidence and the lockfile hash.
- Root LICENSE/COPYING/NOTICE/COPYRIGHT/third-party legal files and license/notice
  directories are collected. This is not a guarantee that every attribution
  embedded elsewhere in source has been legally reconciled.
- **At initial collection, 53 package locations had original license texts;
  one was missing:**
  `abstract-logging@2.0.1`. Its original README is retained as evidence, explicitly
  not accepted as a substitute for the then-missing full license text. The
  approved supplemental snapshot below now supplies that text.

The [npm version metadata](https://registry.npmjs.org/abstract-logging/2.0.1)
identifies source commit `80dfaef91ee87008f4ed2b6e78921d383bccd406`.
The [README at that commit](https://github.com/jsumners/abstract-logging/blob/80dfaef91ee87008f4ed2b6e78921d383bccd406/Readme.md)
has the same external license link as the installed package. The linked
[author's MIT page](https://jsumners.mit-license.org/) currently renders a 2026
copyright year; that does not establish a version-specific historical notice.
No copyright year/text was guessed, dependency replaced or maintainer contacted.
This was initially held for further evidence; the source-history check and
owner-approved snapshot below supersede that missing-text status. R3-A is not
complete solely because a manifest declares MIT.

#### Narrow upstream-history check - 2026-12-01

The approved read-only follow-up found an important distinction: this is missing
**bundled notice material**, not evidence that the package is unlicensed.
The release README explicitly delegates its MIT text to the author's external
license page; the changing year alone does not establish a licensing defect.

- The [exact release tree](https://github.com/jsumners/abstract-logging/tree/80dfaef91ee87008f4ed2b6e78921d383bccd406)
  contains only README, implementation, manifest and test; no standalone license.
  The bounded history query for the literal `LICENSE` path returned no commits.
  This does not assert that every historical filename/branch was searched.
- The license service's
  [2019 author configuration](https://github.com/remy/mit-license/blob/21ac30f351903ff23b399289cb4fdda05fb45f15/users/jsumners.json)
  already names James Sumners as copyright holder. Its
  [README at the same commit](https://github.com/remy/mit-license/blob/21ac30f351903ff23b399289cb4fdda05fb45f15/README.md#copyright)
  explicitly says the date always shows the current year and describes the
  service as a permalink intended for projects without a local license file.
  This predates the package's October 2020 release.
- The linked service currently supplies
  [complete plain-text MIT material](https://jsumners.mit-license.org/license.txt),
  including its 2026 notice. That year was generated by the service, not invented
  by this project. A snapshot would need to retain that text unchanged and record
  the retrieval date, hash and chain from the version-pinned package README.
  It must not be relabelled as an archived 2020 response.

Recommended next implementation: preserve that author-linked text with its
provenance as an explicit version-scoped supplemental notice, rather than
reconstructing a historical year or changing the dependency merely to satisfy
the collector. Maintainer confirmation remains the more conservative alternative
if the owner requires explicit confirmation of the external text's applicability.
No notice override or packaging gate was changed during this history-only pass;
the existing missing-text gate remains in force pending that decision.
No dependencies, builds, ZIPs or running applications were changed, and nobody
was contacted. This evidence does not close attribution review or other R3 gates.

Future normal production builds generate both evidence/notice files in the
stage. ZIP assembly now checks all three application components' output hashes
and the notice-file hash, and **fails before media-tool preparation/Forge** if
original license texts are missing. The supplemental snapshot below now
satisfies this one text-collection check, not the other R3 gates. Original
attribution review and verification inside a newly identified archive remain
required.

Validation: **four focused notice regressions**, client typecheck and affected
lint passed. The final isolated build completed with the explicit missing-text
warning; no application runtime/manual checks, full suite, dependency install,
editor restart or ZIP rebuild was run. Existing chunk-size advisory remains.
Read-only reconciliation verified all **55 collected source text files** against
their hashes and exact inclusion in the aggregate, all 47 engine instances,
the deliberate missing-text packaging rejection, **145 affected-document
relative links/anchors**, script syntax and scoped whitespace. The historical
ZIP SHA-256 still matches the value at the top of this document.

#### Approved linked-license snapshot - 2026-12-01

The owner approved preserving the author-linked MIT text unchanged with
version-scoped provenance, without waiting for maintainer confirmation, and
requested a reminder to consider contacting the maintainer later.
The [source snapshot](../apps/desktop/notices/abstract-logging-2.0.1.json) retains
the complete text in its JSON `text` field, including the service-generated 2026
notice and its original Unicode characters. Decoding that field reproduces the
**1,112 retrieved bytes**, including the absence of a terminal newline:

- Retrieval: `https://jsumners.mit-license.org/license.txt`, 2026-12-01.
- Text SHA-256: `af15a41ce02371f77476b7a201e036c0ae6c5d6d2a233b4e5f0fd5fca123457e`.
- Association: version `2.0.1`, pinned source README/commit, the README's original
  license URL, installed README hash, and the 2019 service evidence above.
- The collector accepts this supplement only for that package/version/license
  and matching README; altered text or mismatched provenance fails explicitly.
  A future dependency version needs a new review, not automatic reuse.
- No historical year was invented and no package in `node_modules` was modified.
  The snapshot is repository source input, so normal builds do not fetch or
  silently update a changing website.

Regenerating notices from the retained analysis traces now covers **all 54
package locations**, including **53 local license sets plus this linked text**.
The generated evidence distinguishes the supplemental text from files shipped
inside the npm package and retains the confirmation status. This resolves the
specific missing-text check, **not** R3-A attribution/new-archive verification,
FFmpeg/Electron obligations or distribution clearance.

**Validation:** six focused notice tests, affected-script lint and syntax passed.
Notice-only regeneration verified exact text inclusion, captured text hash,
application output/aggregate hashes and the unchanged historical ZIP hash.
No application compilation, ZIP build, dependency change, restart, full suite,
commit, push or publication occurred in this snapshot pass.

#### Maintainer confirmation follow-up

- [ ] **Pending reminder; no request sent.** Ask the abstract-logging maintainer
  whether the author-linked MIT text applies to `2.0.1`, and what exact copyright
  notice should be preserved. Check existing upstream discussions first.
- [ ] Record any request/response URL and relevant confirmation here and in the
  snapshot provenance; review whether the captured notice needs correction.
  Request URL: not created. Response: none.

This reminder is not a new text-collection prerequisite or a claim that explicit
confirmation is legally mandatory. The owner chose the linked-text/provenance
route now. Do not automatically contact anyone or discard the reminder because
the collector passes. Revisit it during release review or if upstream provides
relevant clarification; a later webpage change is not automatically a required
notice change for an older dependency.

## 3. Pinned CLI FFmpeg source-material assessment

- Provider archive: [Gyan 9.0.2 essentials ZIP](https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.0.2-essentials_build.zip).
- Provider archive SHA-256:
  `60f467265b1e312373dbcd92200c2618a74850f98d3d078e94296bb3fa2047ba`.
- ffmpeg.exe SHA-256:
  `3256173f3f8bffd7df12227c68adf68025edb1832273a9530688a7bb1ed8edec`.
- ffprobe.exe SHA-256:
  `f0d36ecbbdd3bcfac3efa078c96c7271c2e68b3810595552ac3b7f17e9a65c52`.
- Vendor upstream reference: [FFmpeg commit 946fcce07b](https://github.com/FFmpeg/FFmpeg/commit/946fcce07b).
- Captured configuration includes `--enable-gpl`, `--enable-version3`,
  `--enable-static`, `--enable-libx264`, `--enable-libx265` and other external
  libraries; no `--enable-nonfree` flag was observed.
- Vendor README lists external versions, including x264 `v0.165.3223`, x265
  `4.3-45-g116b875` and rubberband `v4.0.0`. It is not a complete source/build
  archive. For example, configured gnutls/gmp/libxml2 inputs do not have matching
  version entries in that version list.
- The [exact provider release](https://github.com/GyanD/codexffmpeg/releases/tag/9.0.2)
  has six binary-archive assets; no matching complete-source asset was found
  among those attachments. GitHub's automatic source snapshot is of the
  **codexffmpeg repository**, not proof of all inputs to the FFmpeg binaries.
  Other provider source-delivery arrangements have not been verified.

The shipped GPLv3 text defines Corresponding Source in section 1 and describes
object-code/source conveyance options in section 6. For a download route, section
6(d) permits equivalent source access, including another server with clear
directions and continuing availability obligations; it is not simply a rule to
link to any upstream repository. FFmpeg's web checklist primarily discusses
LGPL linking and must not be blindly applied to this GPLv3 static build.

Next action: obtain and verify matching source, applicable library inputs,
patches/configuration and build-control scripts/materials for the actual
binaries, and select/document an appropriate source-access/retention arrangement.
If the supplier cannot provide sufficient materials, separately evaluate a
different supplier or a maintainable build pipeline. **No supplier/encoder switch
or new source-hosting commitment is authorized by this inventory.**

### Bounded supplier-source check - 2026-12-01

**Outcome: supplier inquiry route identified; R3-B remains open.** This pass
checked the official builds page, supplier repository README, exact `9.0.2`
release/tag, existing public source requests and our retained build records.
It did not download another build/source archive, contact anyone, change tools,
compile source, rebuild the ZIP or investigate an alternative supplier.

| Question | Verified evidence | Remaining gap |
|---|---|---|
| Which release are we assessing? | Retained provenance pins `9.0.2-essentials_build-www.gyan.dev`, archive hash and executable hashes above | The live site's newer `9.1` build is not a substitute for this evidence |
| What does the release provide publicly? | [Release 9.0.2](https://github.com/GyanD/codexffmpeg/releases/tag/9.0.2) lists six binary archives; its body links FFmpeg revision `946fcce07b` | No complete matching source/build-material attachment identified among those assets |
| Does the repository source archive establish completeness? | The [tagged repository](https://github.com/GyanD/codexffmpeg/tree/9.0.2) has README and `.github` at its root; the repository describes itself as support site/binary mirror | Its automatic GitHub source archive is not established as the corresponding-source package for the executables |
| Where does the supplier direct source requests? | [Owner response on issue 249](https://github.com/GyanD/codexffmpeg/issues/249#issuecomment-6264377917) asks requesters to send requests from an official email address with an app/organization link | That reply supplies a contact process, not the requested sources or a verified end-user source-download route |
| Does that discussion cover our variant? | The original issue asks about `9.0.2` full; a separate participant asks about essentials and lists the same two executable hashes as our retained provenance | The participant's request is not supplier confirmation of complete sources; this pass posted nothing |
| Is this contact direction corroborated? | The owner also directs the [8.1.2 source-manifest requester](https://github.com/GyanD/codexffmpeg/issues/246#issuecomment-6141911951) to official email; the [builds page](https://www.gyan.dev/ffmpeg/builds/#notes) gives query/contact instructions | The older release's sources/versions cannot establish a match for `9.0.2` |

The exact-version owner reply was independently checked through its GitHub
comment record (`GyanD`, association `OWNER`, 2026-10-19), not accepted solely
from search snippets or another requester's assertions. A closed issue is not
evidence that we have obtained or verified its requested materials. No
non-public exchange or supplier fulfillment was inspected, so this assessment
does **not** claim that complete sources are unavailable or that the supplier
has violated its license.

#### Material and release-instruction requirements

Before approving this build for our downloadable ZIP, establish:

1. Matching FFmpeg source and applicable linked dependency sources/revisions,
   patches and build-control/configuration materials. The README's revision,
   compiler (`gcc 16.2.0`, MSYS2 designation), configuration flags and partial
   external-version list are useful starting evidence, not proof of completeness.
   In particular, configured GnuTLS/GMP/libxml2 inputs still lack matching
   version entries in that list.
2. Applicable dependency license/copyright/NOTICE materials for what is actually
   included, with any exclusions explained rather than silently assumed.
3. A documented source-access arrangement suitable for our own download route.
   For a GPLv3 section 6(d) approach, give clear directions alongside the binary
   download to equivalent source access, without an additional charge, and
   preserve availability as required. Sources may be on another server; merely
   directing our users to email the supplier is not the equivalent-access route
   we have verified or selected.
4. Release instructions distinguishing original app licensing, the separate
   GPLv3 CLI executables and Electron's different `ffmpeg.dll`. Include the chosen
   source location and retained build/license evidence; do not label the complete
   ZIP Apache-2.0 or present the top-level FFmpeg revision as all dependency sources.

This list is based on sections 1 and 6 of the retained supplier GPLv3 text.
Section 1 expressly excludes qualifying System Libraries and certain unmodified
general-purpose tools; do not demand every toolchain component's source without
assessing applicability. Source/build correspondence is the requirement being
checked, not a new demand for byte-identical reproducible binaries. An online
GNU-text fetch failed in this pass; the already retained full GPLv3 text was used
instead. The separate R3-D legal/patent/applicability questions are not resolved.

#### Historical supplier-request option (deferred)

Keep the pinned build for local development while the release hold remains.
The next bounded action is an owner-reviewed supplier request identifying
`9.0.2 essentials`, FFmpeg revision and both executable hashes above, asking for
the matching materials/notices and source-delivery instructions. Use the
supplier's published contact process. If there is no organization, describe the
independent open-source project honestly and ask what project identification
they accept; do not invent an organization or disclose unrelated information.
Share only approved public project/build details, not private code, footage,
logs or credentials.

No request is prepared/sent automatically and no source-hosting commitment is
made here. If adequate materials cannot be obtained, return to the owner to
choose whether to evaluate another supplier/build route. Do not silently swap
FFmpeg, change the exporter or extend this into a broad legal investigation.
Documentation-only follow-up: no runtime tests/builds are warranted for this pass.

## 4. Explicit remaining blockers

| ID | Status / missing evidence | Exit evidence required |
|---|---|---|
| R3-A | Text collection covers all 54 locations using the approved abstract-logging snapshot; attribution review and new-archive verification remain open | Review embedded attributions/helper coverage and supplemental provenance; verify notices/hashes inside a newly identified archive; retain the non-blocking maintainer-confirmation reminder above |
| R3-B | Supplier's official-email inquiry route verified; complete matching CLI source/build materials and dependent notices not yet obtained/verified | Obtain matching materials through the supplier or separately approve another route; verify source/build-input and notice coverage; document source access/availability for our download |
| R3-C | Electron runtime per-component notice/source mapping incomplete | Exact EXE/DLL/runtime-asset mapping, especially separate ffmpeg.dll; verify aggregate coverage and any additional source/redistribution obligations |
| R3-D | Distribution/patent/legal questions unresolved | Resolve applicable obligations for the intended distribution; escalate uncertainty rather than declaring clearance from this inventory |
| RELEASE-E | Other publication gates still open | Clean-Windows evidence, release configuration review, exact reviewed source/version/tag, Windows/signing/reputation disclosures and explicit publication approval |

R3-A/C can be addressed incrementally without repeating editing acceptance.
Do not delete or rewrite upstream license texts, label the whole ZIP Apache-2.0,
or assert that a separate-process boundary automatically settles all licensing.
No release blocker was silently closed and no public artifact was uploaded.

## 5. Decisions and references

- Ordinary feedback destination: [GitHub Issues](https://github.com/tombeng027/video-editor-prototype/issues).
  Public visibility and Issues enabled were confirmed through public repository
  metadata on 2026-12-01. Support is volunteer/best-effort, without guaranteed
  response/fix times or implementation commitments. Sensitive/security reports
  must not be posted publicly; see [contribution guidance](../CONTRIBUTING.md#reports-and-sponsorship).
- GitHub CLI metadata access failed with HTTP 401; no credentials were changed.
  The bounded provider/repository checks used unauthenticated public API
  metadata instead. This does not block the ordinary public Issues URL.
- [FFmpeg legal guidance](https://ffmpeg.org/legal.html);
  [GPLv3 sections 1 and 6](https://www.gnu.org/licenses/gpl-3.0.html);
  [Electron license](https://github.com/electron/electron/blob/v44.5.1/LICENSE).

The current user-facing instructions are maintained in
[README](../README.md), [local-preview read-me](../apps/desktop/LOCAL-PREVIEW.txt),
[Help content](../apps/client/src/helpContent.ts) and the
[run/manual guide](./13-run-and-manual-testing.md). Source updates from this pass
will enter a ZIP only on a later explicitly run packaging command.

## 6. Validation and handoff

- Reviewed ZIP SHA-256 remains the value above. The inspected client and engine
  bundle bytes were hash-matched to their actual entries in that ZIP.
- All 47 engine package/version/declared-license rows matched the source-boundary
  evidence and installed manifests; client candidates retain the trace limitation.
- 214 relative documentation links/anchors, canonical read-me policy/copy wiring
  and whitespace checks passed.
- 12 focused Help tests, client typecheck, affected source/script lint and
  packaging-script syntax checks passed. These validate the changed reporting
  destination/copy, not a rebuilt archive.
- No dependencies were installed; no application rebuild/restart, packaged/manual
  retest, full suite, CI, commit, push or publication occurred in this pass.
  Changes remain local on `fix/audio-preview-continuity`.
