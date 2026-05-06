const obsidian = require("obsidian");

const HEADING_REGEX = /^(#{1,6})\s+\S/;
const MARKDOWN_LINK_REGEX = /\[([^\]\n]+)\]\(([^)\s]+(?:\s+"[^"]*")?)\)/g;
const BARE_URL_REGEX = /\bhttps?:\/\/[^\s<>"')\]]+/g;

class OpenLinkUnderHeaderPlugin extends obsidian.Plugin {
  async onload() {
    this.addCommand({
      id: "open-link-under-current-header",
      name: "Open link under current header",
      editorCallback: (editor) => {
        this.openLinksForCurrentHeading(editor);
      }
    });
  }

  openLinksForCurrentHeading(editor) {
    const cursor = editor.getCursor();
    const lines = this.getEditorLines(editor);
    const heading = this.findClosestHeading(lines, cursor.line);

    if (!heading) {
      new obsidian.Notice("No heading found above the cursor.");
      return;
    }

    const endLine = this.findSectionEnd(lines, heading);
    const links = this.collectLinks(lines, heading.line + 1, endLine);

    if (links.length === 0) {
      new obsidian.Notice("No links found under the current heading.");
      return;
    }

    new LinkPickerModal(this.app, links).open();
  }

  getEditorLines(editor) {
    const lines = [];

    for (let index = 0; index < editor.lineCount(); index += 1) {
      lines.push(editor.getLine(index));
    }

    return lines;
  }

  findClosestHeading(lines, cursorLine) {
    for (let line = cursorLine; line >= 0; line -= 1) {
      const match = lines[line].match(HEADING_REGEX);

      if (match) {
        return {
          level: match[1].length,
          line
        };
      }
    }

    return null;
  }

  findSectionEnd(lines, heading) {
    for (let line = heading.line + 1; line < lines.length; line += 1) {
      const match = lines[line].match(HEADING_REGEX);

      if (match && match[1].length <= heading.level) {
        return line;
      }
    }

    return lines.length;
  }

  collectLinks(lines, startLine, endLine) {
    const links = [];

    for (let lineNumber = startLine; lineNumber < endLine; lineNumber += 1) {
      const line = lines[lineNumber];
      const markdownRanges = this.collectMarkdownLinks(line, lineNumber, links);
      this.collectBareUrls(line, lineNumber, markdownRanges, links);
    }

    return links;
  }

  collectMarkdownLinks(line, lineNumber, links) {
    const ranges = [];

    MARKDOWN_LINK_REGEX.lastIndex = 0;

    let match;
    while ((match = MARKDOWN_LINK_REGEX.exec(line)) !== null) {
      const matchIndex = match.index || 0;

      if (matchIndex > 0 && line[matchIndex - 1] === "!") {
        continue;
      }

      const rawUrl = match[2];
      const url = rawUrl.split(/\s+"/)[0];

      ranges.push([matchIndex, matchIndex + match[0].length]);
      links.push({
        title: match[1],
        url,
        line: lineNumber
      });
    }

    return ranges;
  }

  collectBareUrls(line, lineNumber, markdownRanges, links) {
    BARE_URL_REGEX.lastIndex = 0;

    let match;
    while ((match = BARE_URL_REGEX.exec(line)) !== null) {
      const matchIndex = match.index || 0;

      if (markdownRanges.some(([start, end]) => matchIndex >= start && matchIndex < end)) {
        continue;
      }

      const url = match[0].replace(/[.,;:!?]+$/, "");
      links.push({
        title: url,
        url,
        line: lineNumber
      });
    }
  }
}

class LinkPickerModal extends obsidian.SuggestModal {
  constructor(app, links) {
    super(app);
    this.links = links;
    this.setPlaceholder("Choose a link to open");
  }

  getSuggestions(query) {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) {
      return this.links;
    }

    return this.links.filter((link) => {
      return link.title.toLowerCase().includes(normalizedQuery) || link.url.toLowerCase().includes(normalizedQuery);
    });
  }

  renderSuggestion(link, element) {
    const wrapper = element.createDiv({ cls: "open-link-under-header-suggestion" });
    wrapper.createDiv({
      cls: "open-link-under-header-title",
      text: link.title
    });

    if (link.title !== link.url) {
      wrapper.createDiv({
        cls: "open-link-under-header-url",
        text: link.url
      });
    }
  }

  onChooseSuggestion(link) {
    openExternalUrl(link.url).catch((error) => {
      console.error("Failed to open external link", error);
      new obsidian.Notice("Could not open the selected link.");
    });
  }
}

async function openExternalUrl(url) {
  if (obsidian.Platform.isDesktopApp) {
    const electron = require("electron");
    await electron.shell.openExternal(url);
    return;
  }

  window.open(url, "_blank");
}

module.exports = OpenLinkUnderHeaderPlugin;
