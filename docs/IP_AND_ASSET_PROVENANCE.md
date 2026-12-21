# IP and Asset Provenance Register

This register reduces avoidable rights risk. It is not a legal opinion, proof of title or guarantee that a name is available.

## Project-authored material in this change

| Asset | Path | Provenance / handling |
|---|---|---|
| Character profile and system identity | `src/lib/character/neurospider.ts` | Written specifically for CallYourHero; no external character text is incorporated. |
| Default vector portrait | `public/avatars/neurospider/neurospider.svg` | Original geometric SVG authored for this project; no third-party image is embedded. |
| Character canon and art direction | `docs/neurospider/` | Project-authored fictional text and design constraints. |
| Child mission copy | `templates/*.json` | Rewritten project mission text; excludes the cosmic conflict from child-facing sessions. |

## Third-party code retained

`src/lib/live/audio-recorder.ts` and `src/lib/live/audio-player.ts` contain adaptations from `google-gemini/live-api-web-console`, licensed under Apache License 2.0. The attribution is retained in `NOTICE`, and the license text is included in `THIRD_PARTY_LICENSES/Apache-2.0.txt`. Do not remove these notices while the adapted code remains.

## Assets removed from the public repository

The prior `legacy/codivibes/` snapshot, its portrait image, and the repository-bundled `private-clips/*.mp4` files are removed because their ownership and redistribution permissions were not documented in the repository. Do not restore them unless written permission or a suitable licence is recorded here. The legacy analysis document remains as historical notes only; it is not permission to reuse the old code or media.

## Future uploads

Parents may upload only images and clips they created, own or are licensed to use. Uploaded media is not automatically rights-cleared by being stored in private Blob or IndexedDB. Production clips must remain in private storage and must not be added to Git. This change uses a new private Blob namespace (`clips/neurospider-v2/`) and a new browser IndexedDB store, so previously stored clips are not automatically surfaced. Old private Blob objects and old browser data are not deleted by this patch; review and delete them separately after confirming ownership.

## Name and trademark

Copyright clearance for artwork and story is separate from trademark clearance for `NEURO-SPIDER` / `NeuroSpider`. The name has historical third-party trademark records and current third-party uses in technology research. Its live status and relevant classes in Germany, the EU, the United States and target markets have not been comprehensively cleared. Do not represent the name as registered, exclusive or legally cleared; obtain an official trademark search before commercial launch or filing.

## Hero intro and story files

`public/intro/intro-neurospider.mp4` and `public/story/neurospider-glava-1.pdf` are public repository files. Add them only when they are project-authored (or licensed for redistribution) and show the original NeuroSpider design. The family hero's intro is uploaded to the private clip store (`intro` kind) and must never be committed.
