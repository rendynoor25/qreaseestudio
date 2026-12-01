# Qreasee MVP feature audit

Checked against `Qreasee MVP Feature Guide.docx` on 1 December 2026. The document is a product specification; this file records implementation and test evidence, not additional instructions.

| Area | Current result | Evidence or remaining gap |
| --- | --- | --- |
| Line, rectangle, circle, numeric input, undo/redo, Delete | Verified locally | Browser end-to-end suite; line loop creates a face. Rust geometry and topology tests cover vertical faces and line intersections. |
| Live collaboration | Verified locally | Two clients exchange comments and preview outlines; a concurrent edit and Delete are exercised. Signed-in Supabase collaboration was not available to this automated run. |
| Comments | Improved, cloud retest needed | Browser test saves a comment and reads it from a second client. A simultaneous collaborator edit is covered. The UI now shows the server error, retries a revision conflict once, and keeps comment fields within database limits. The reported production failure cannot be confirmed resolved without a signed-in cloud retest. |
| SKP import | Verified with sample, reduced detail | `sumedang - rendy.skp` (40.5 MB) imports through the browser worker as 90 objects and 12,000 of 817,751 source triangles. The 500 MB input limit is enforced, but files close to that size have not been tested and may exceed browser memory. Small details in the source may be omitted. |
| Model DWG export | Verified locally | The exported sample model reopens in `DwgReader` with 12,001 `Face3D` entities. Interoperability with AutoCAD and other CAD apps remains untested. |
| Layout DWG export | Verified locally | Exported Layout reopens with line and text entities. |
| Arc | Partial | The current center/radius interaction differs from the guide's start/end/bulge flow. Closed arcs mixed with lines need a browser test. |
| Materials | Partial | Palette, upload, scale, apply and reset exist. The guide's drag and drop interaction and all material rules are not verified. |
| Group and component | Partial | Core grouping exists. Nested editing and all guide behaviors are not covered by the current test suite. |
| Move, rotate, scale, offset, orbit, pan, zoom | Partial | Tools exist; the complete gesture and numeric matrix has not been retested in this audit. |
| Save/load and project browser | Partial | Local and cloud persistence code exists. Production cloud storage and large imported-model save are not verified by the local suite. |
| Layer CRUD, active layer, visibility, DWG layers | Missing | There is no per-object layer model or layer management UI. Export does not map object names or layers as the guide requires. |
| Section cut DWG | Missing | Section planes work in the viewport; basic 2D section export to DWG is not implemented. |

Run `npm run verify` and `npm run test:e2e` for the local checks. Set `QREASEE_TEST_SKP_PATH` to an SKP file path before `npm run test:e2e` to exercise that file through the browser importer and DWG exporter.
