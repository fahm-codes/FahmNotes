# FahmNotes v1.0

An open-source, offline-first, 3-in-1 note-taking app combining the best of **Notion**, **Evernote**, and **Obsidian**, built for the **FahmWorld Personal App Ecosystem**.

Built by **fahm-codes** (Md Fahmid Hasan Sunny).

## Core Features

- **Branding & UI**: Transparent FahmNotes logo (no background box), matte black custom splash screen (~1s fade-out), Dark Mode (matte black, subtle glassmorphic surfaces) & High-Contrast Light Mode toggle with theme-aware icons.
- **Notion-Style Block Editor & Database**: Live-preview Markdown editor with slash commands (`/h1`, `/h2`, `/h3`, `/todo`, `/code`, `/callout`, `/quote`, `/divider`, `/table`) and a Notebook Database/Table view toggle (Title, Status, Tag, Due Date).
- **Evernote-Style Quick Capture & Organization**: Notebooks (folders), Multi-Tags, Pinned Notes, instant full-text global search, and a `+` FAB for New Note, Checklist, Voice Note (saved privately), and Attach Image.
- **Obsidian-Style Local-First & Knowledge Graph**: Pure Markdown (`.md`) files with YAML frontmatter stored in private internal app storage, optional **Export Vault (.zip)** backup, `[[wikilinks]]` with autocomplete, automatic **Backlinks** section, and an interactive **2D Knowledge Graph View**.
- **In-App Auto-Update & Private Storage**: Attachments, voice recordings, and vault files stay hidden in internal app storage (`filesDir`). Deleting a note permanently deletes its associated files. Checks GitHub Releases metadata, downloads APK in-app, installs via Android `FileProvider` (no browser redirect), and cleans up old APKs after update.
- **Report & Feedback (Shake-to-Report)**: Submit bug reports and feedback directly to GitHub Issues. Trigger automatically by shaking the phone 3 times.

## Development

```bash
npm install
npm run test     # run core markdown/search/graph/semver unit tests
npm run build    # type-check & build web bundle
npm run dev      # local preview server (http://localhost:5173)
```

## Android Build

```bash
npm run build
npx cap add android   # first time only
npx cap sync android
cd android && ./gradlew assembleDebug
```
