import type { Note } from './types.ts';

const now = () => new Date().toISOString();

export function createSeedNotes(): Note[] {
  const ts = now();
  return [
    {
      id: 'welcome-fahmnotes',
      title: 'Welcome to FahmNotes',
      parentId: null,
      notebook: 'Getting Started',
      tags: ['welcome', 'fahmworld', 'guide'],
      pinned: true,
      status: 'Done',
      dueDate: '',
      created: ts,
      updated: ts,
      updatedAt: ts,
      attachments: [],
      body: `# Welcome to FahmNotes

> [!NOTE] Your offline-first 3-in-1 workspace combining **Notion**, **Evernote**, and **Obsidian** — built by **fahm-codes** for the FahmWorld Personal App Ecosystem.

## Try These Right Now
- [x] Matte black splash screen & Dark / Light toggle
- [ ] Type \`/\` anywhere to open **Slash Commands** (\`/h1\`, \`/bullet\`, \`/numbered\`, \`/todo\`, \`/code\`, \`/callout\`, \`/quote\`, \`/divider\`, \`/table\`)
- [ ] Type \`[[\` to link to another note with live autocomplete
- [ ] Use inline #hybrid tags anywhere inside your notes

## Connected Notes
- See [[FahmNotes Roadmap]] for your notebook Database/Table view
- Check [[Slash Commands Guide]] for formatting blocks
- Explore [[Knowledge Graph Tips]] to connect ideas

---

Every note is stored privately on-device as pure Markdown (\`.md\`) with YAML frontmatter.`,
    },
    {
      id: 'fahmnotes-roadmap',
      title: 'FahmNotes Roadmap',
      parentId: null,
      notebook: 'Projects',
      tags: ['roadmap', 'v1', 'tasks'],
      pinned: true,
      status: 'In Progress',
      dueDate: '2026-12-30',
      created: ts,
      updated: ts,
      updatedAt: ts,
      attachments: [],
      body: `# FahmNotes v1.0 Roadmap

Switch this notebook to **Table View** to track Title, Status, Tag, and Due Date like a Notion database.

- [x] Pure local Markdown vault with YAML frontmatter
- [x] Transparent logo & matte black splash screen
- [x] Voice Note & Image private quick capture
- [ ] Complete emulator verification gate

Related: [[Welcome to FahmNotes]] and [[Knowledge Graph Tips]].`,
    },
    {
      id: 'slash-commands-guide',
      title: 'Slash Commands Guide',
      parentId: 'welcome-fahmnotes',
      notebook: 'Getting Started',
      tags: ['guide', 'markdown', 'editor'],
      pinned: false,
      status: 'Done',
      dueDate: '',
      created: ts,
      updated: ts,
      updatedAt: ts,
      attachments: [],
      body: `# Slash Commands Guide

Type \`/\` on a line to insert any Notion-style block:

| Command | Block |
| --- | --- |
| /h1 /h2 /h3 | Headings |
| /bullet /numbered | Bullet & numbered lists |
| /todo | Interactive checkbox |
| /code | Syntax-styled code block |
| /callout | Highlighted note callout |
| /quote | Block quote |
| /divider | Horizontal divider |
| /table | Markdown table |

\`\`\`ts
// Example stored directly in your local vault
const note = {
  title: "My Idea",
  offlineFirst: true,
};
\`\`\`

Back to [[Welcome to FahmNotes]].`,
    },
    {
      id: 'knowledge-graph-tips',
      title: 'Knowledge Graph Tips',
      parentId: 'fahmnotes-roadmap',
      notebook: 'Projects',
      tags: ['obsidian', 'graph', 'wikilinks'],
      pinned: false,
      status: 'Todo',
      dueDate: '2027-01-05',
      created: ts,
      updated: ts,
      updatedAt: ts,
      attachments: [],
      body: `# Knowledge Graph Tips

> Link any two notes with double brackets like [[Welcome to FahmNotes]] or [[FahmNotes Roadmap]].

FahmNotes automatically:
1. Shows **autocomplete suggestions** while you type \`[[\`
2. Builds a **Backlinks** index for every target note
3. Draws an interactive **2D Knowledge Graph** where you can pan, zoom, drag, and tap any node to open it.

Also review [[Slash Commands Guide]].`,
    },
  ];
}
