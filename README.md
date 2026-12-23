# FahmNotes

A pure, local-first, offline-ready **Native Android** note-taking app built with **Flutter**, combining Notion's block/slash-command editing with Obsidian's bidirectional knowledge linking inside the **FahmWorld** dark glassmorphic design language.

Built by **Md Fahmid Hasan Sunny (fahm-codes)**.

## Download APK

- **Latest Release:** [GitHub Releases (Latest)](https://github.com/fahm-codes/FahmNotes/releases/latest)
- **Latest CI Build Artifact (`FahmNotes-main.apk`):** [Download from GitHub Actions Run #4](https://github.com/fahm-codes/FahmNotes/actions/runs/51304245268)
- **All Builds:** [GitHub Actions](https://github.com/fahm-codes/FahmNotes/actions)

## Highlights

- **Zero Dummy Data:** Clean empty state on first launch with a prominent `+ New Note` button.
- **Local-First Markdown Storage:** Every note is saved privately on-device as a clean `.md` file with YAML frontmatter and instant debounced auto-save (600ms). No account or cloud required.
- **4 Signature FahmWorld Dark Glassmorphic Themes:** Coral, Sunset Amber, Electric Indigo, and Cobalt Tangerine (persisted locally).
- **Hybrid Editor (Notion + Obsidian):**
  - `/` slash commands for H1, H2, H3, Checklists, Bullet/Numbered Lists, Code Blocks, Quote/Callout boxes, and Dividers.
  - `[[wikilinks]]` autocomplete dropdown of local notes.
  - Inline `#tags` extraction and filtering.
  - Collapsible **Linked Mentions / Backlinks** panel at the bottom of every note.
  - Subtle word & character count in the editor menu.
- **Interactive 2D Graph View:** Pan, zoom, and tap connected nodes to open notes.
- **Local Backup & Export:** Share or export any note as a `.md` file or plain text.

## Project Structure

```
lib/
├── core/
│   ├── models/       # Note, graph, and slash command models
│   ├── services/     # Local Markdown vault storage & parser
│   ├── state/        # Lightweight Provider state controllers
│   ├── theme/        # 4 FahmWorld dark glassmorphic themes
│   └── widgets/      # Reusable glassmorphic card & bottom nav
├── features/
│   ├── vault/        # Home vault, folders, list/grid, search
│   ├── editor/       # Hybrid editor, slash menu, wikilinks, backlinks
│   ├── graph/        # Interactive 2D node-link graph view
│   └── settings/     # Theme switcher, vault stats, about
└── main.dart
```

## CI / APK Build

Pushes to `main` automatically run `.github/workflows/build-apk.yml` using `subosito/flutter-action`, executing `flutter analyze`, `flutter test`, and uploading the built Android APK artifact.

## License

MIT — Copyright (c) 2026 Md Fahmid Hasan Sunny (fahm-codes).
