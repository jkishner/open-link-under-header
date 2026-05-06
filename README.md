# Open Link Under Header

Open Link Under Header is an Obsidian plugin that opens a quick picker of links from the closest Markdown heading section.

## How it works

Place the cursor on or below a heading, run **Open link under current header** from the command palette, then choose a link with the arrow keys and press `Enter`.

- Markdown links display the bracket title, such as `Example` for `[Example](https://example.com)`.
- Plain URLs display the URL itself.
- Links in YAML frontmatter are ignored.
- The selected link opens in your default browser.

The plugin uses the nearest heading above the cursor, including when the cursor is on the heading itself. It searches that heading's section until the next heading of the same or higher level. If there is no heading above the cursor, it shows all links in the note.

Conceived by Jeffrey Kishner, vibe-coded with ChatGPT.
