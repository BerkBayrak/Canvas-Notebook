
A dark, minimal UI in the spirit of Obsidian's canvas and Milanote — but with zero setup and a file-based backend you fully own.

---

##  Quick start

Requirements: **PHP 8.1+** (no Composer, no npm, no database).

```bash
git clone https://github.com/your-username/canvas-notebook.git
cd canvas-notebook
php -S localhost:8000 router.php
```

Open **http://localhost:8000/** — you'll land on a "Getting Started" notebook that demonstrates every feature (dragging, resizing, colors, wiki-links, search, shortcuts) with live, real notes.

> `router.php` is only needed for PHP's built-in dev server — it blocks direct HTTP access to `/data` and `/app`. Under a real web server (Apache/Nginx) this is handled by `.htaccess` / server config instead — see [Deployment](#-deployment) below.

---

## 🗂 Project structure

```text
canvas-notebook/
├── app/
│   ├── Controllers/     # NotebookController, NoteController
│   ├── Models/          # Notebook, Note — validation & defaults
│   ├── Services/        # JsonStorage — all file I/O (locking, atomic writes)
│   └── Core/            # Request, Response, autoloader
├── api/
│   ├── notebooks.php    # REST endpoint for notebooks
│   ├── notes.php        # REST endpoint for notes
│   └── search.php       # Global search endpoint
├── data/
│   ├── notebooks.json   # Your notebooks live here
│   └── notes.json       # Your notes live here
├── public/
│   ├── index.php        # SPA shell
│   └── assets/
│       ├── css/style.css
│       └── js/
│           ├── app.js               # Entry point / orchestrator
│           ├── managers/            # CanvasManager, NoteManager, LinkManager,
│           │                        # NotebookManager, SearchManager, etc.
│           └── utils/
├── router.php            # Dev-server router (blocks /data, /app)
└── README.md
```

No SQL, no ORM, no build pipeline — every layer is plain, readable PHP and JS.

---

##  REST API

All responses are `{ "success": true, "data": ... }` or `{ "success": false, "error": "..." }`.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/notebooks.php` | List all notebooks |
| `GET` | `/api/notebooks.php?id=nb_1` | Get one notebook |
| `POST` | `/api/notebooks.php` | Create a notebook (`title` required) |
| `PUT` | `/api/notebooks.php?id=nb_1` | Update title / description / canvas state |
| `DELETE` | `/api/notebooks.php?id=nb_1` | Delete a notebook and its notes |
| `GET` | `/api/notes.php?notebook_id=nb_1` | List notes in a notebook |
| `POST` | `/api/notes.php` | Create a note |
| `POST` | `/api/notes.php?id=note_1&action=duplicate` | Duplicate a note |
| `PUT` | `/api/notes.php?id=note_1` | Update position / size / content / color |
| `DELETE` | `/api/notes.php?id=note_1` | Delete a note |
| `GET` | `/api/search.php?q=term` | Search notebooks + notes |

### Data shapes

```json
// notebooks.json
{
  "id": "nb_001",
  "title": "Projects",
  "description": "Project-related notes",
  "canvas": { "x": 0, "y": 0, "zoom": 1 }
}
```

```json
// notes.json
{
  "id": "note_001",
  "notebook_id": "nb_001",
  "title": "Laravel Project",
  "content": "Auth notes...\n\nSee [[JWT Setup]]",
  "x": 450, "y": 300, "width": 280, "height": 220,
  "color": "#1e1e1e",
  "z_index": 1
}
```

---

##  Wiki-links

Type `[[Note Title]]` anywhere in a note's content:

- If a note with that title doesn't exist yet, it's created automatically (placed next to the source note)
- If it already exists, no duplicate is created — the note just links to it
- An arrow is drawn from the source note to the target, and follows both notes as you drag them
- Auto-creation is debounced, so typing `n` → `no` → `not` creates **one** note (`not`), not three

---

##  Deployment

**Apache** — point the document root at the project root (not `public/`, since `api/` and `data/` are siblings of it). Make sure `AllowOverride All` is enabled so `data/.htaccess` and `app/.htaccess` can block direct access to those folders — verify by requesting `/data/notes.json` directly; it must return `403`.

**Nginx** — set the document root to the project root and add:
```nginx
location ^~ /data/ { deny all; return 403; }
location ^~ /app/  { deny all; return 403; }
```

**PHP built-in server** — use `php -S localhost:8000 router.php` (not plain `php -S`, or `/data` becomes publicly downloadable).

The frontend uses relative paths throughout, so the app works correctly whether it's hosted at the domain root or in a subdirectory (`https://example.com/canvas-notebook/public/`).

---

##  Security notes

- `data/` and `app/` are never web-accessible (enforced via `.htaccess` under Apache, or `router.php` under the PHP dev server)
- All `id` parameters are validated against a strict allow-list regex (no path traversal)
- Note content is always rendered via `textContent`/`<textarea>`, never `innerHTML` — no stored XSS
- File writes use `LOCK_EX` with atomic rename-on-write

##  Known limitations

- File-based storage means "last write wins" under concurrent edits — fine for personal/small-team use, not built for high-concurrency multi-user editing
- Undo/redo history is in-memory and resets on page reload
- Wiki-links match by exact (case-insensitive) title — renaming a linked note breaks the link until the reference is updated

---

##  License

MIT — do whatever you want with it.
