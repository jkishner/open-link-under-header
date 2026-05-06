import { App, Editor, Notice, Platform, Plugin, SuggestModal } from "obsidian";

interface LinkCandidate {
  title: string;
  url: string;
  line: number;
}

interface Heading {
  level: number;
  line: number;
}

const HEADING_REGEX = /^(#{1,6})\s+\S/;
const MARKDOWN_LINK_REGEX = /\[([^\]\n]+)\]\(([^)\s]+(?:\s+"[^"]*")?)\)/g;
const BARE_URL_REGEX = /\bhttps?:\/\/[^\s<>"')\]]+/g;

export default class OpenLinkUnderHeaderPlugin extends Plugin {
  async onload() {
    this.addCommand({
      id: "open-link-under-current-header",
      name: "Open link under current header",
      editorCallback: (editor: Editor) => {
        this.openLinksForCurrentHeading(editor);
      }
    });
  }

  private openLinksForCurrentHeading(editor: Editor) {
    const cursor = editor.getCursor();
    const lines = this.getEditorLines(editor);
    const heading = this.findClosestHeading(lines, cursor.line);
    const startLine = heading ? heading.line + 1 : 0;
    const endLine = heading ? this.findSectionEnd(lines, heading) : lines.length;

    const links = this.collectLinks(lines, startLine, endLine);

    if (links.length === 0) {
      new Notice(heading ? "No links found under the current heading." : "No links found in this note.");
      return;
    }

    new LinkPickerModal(this.app, links).open();
  }

  private getEditorLines(editor: Editor): string[] {
    const lines: string[] = [];

    for (let index = 0; index < editor.lineCount(); index += 1) {
      lines.push(editor.getLine(index));
    }

    return lines;
  }

  private findClosestHeading(lines: string[], cursorLine: number): Heading | null {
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

  private findSectionEnd(lines: string[], heading: Heading): number {
    for (let line = heading.line + 1; line < lines.length; line += 1) {
      const match = lines[line].match(HEADING_REGEX);

      if (match && match[1].length <= heading.level) {
        return line;
      }
    }

    return lines.length;
  }

  private collectLinks(lines: string[], startLine: number, endLine: number): LinkCandidate[] {
    const links: LinkCandidate[] = [];
    const frontmatterEndLine = this.findFrontmatterEndLine(lines);

    for (let lineNumber = startLine; lineNumber < endLine; lineNumber += 1) {
      if (frontmatterEndLine !== null && lineNumber <= frontmatterEndLine) {
        continue;
      }

      const line = lines[lineNumber];
      const markdownRanges = this.collectMarkdownLinks(line, lineNumber, links);
      this.collectBareUrls(line, lineNumber, markdownRanges, links);
    }

    return links;
  }

  private findFrontmatterEndLine(lines: string[]): number | null {
    if (lines[0]?.trim() !== "---") {
      return null;
    }

    for (let lineNumber = 1; lineNumber < lines.length; lineNumber += 1) {
      if (lines[lineNumber].trim() === "---") {
        return lineNumber;
      }
    }

    return null;
  }

  private collectMarkdownLinks(line: string, lineNumber: number, links: LinkCandidate[]): Array<[number, number]> {
    const ranges: Array<[number, number]> = [];

    MARKDOWN_LINK_REGEX.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = MARKDOWN_LINK_REGEX.exec(line)) !== null) {
      const matchIndex = match.index ?? 0;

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

  private collectBareUrls(
    line: string,
    lineNumber: number,
    markdownRanges: Array<[number, number]>,
    links: LinkCandidate[]
  ) {
    BARE_URL_REGEX.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = BARE_URL_REGEX.exec(line)) !== null) {
      const matchIndex = match.index ?? 0;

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

class LinkPickerModal extends SuggestModal<LinkCandidate> {
  constructor(app: App, private readonly links: LinkCandidate[]) {
    super(app);
    this.setPlaceholder("Choose a link to open");
  }

  getSuggestions(query: string): LinkCandidate[] {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) {
      return this.links;
    }

    return this.links.filter((link) => {
      return (
        link.title.toLowerCase().includes(normalizedQuery) ||
        link.url.toLowerCase().includes(normalizedQuery)
      );
    });
  }

  renderSuggestion(link: LinkCandidate, element: HTMLElement) {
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

  async onChooseSuggestion(link: LinkCandidate) {
    try {
      await openExternalUrl(link.url);
    } catch (error) {
      console.error("Failed to open external link", error);
      new Notice("Could not open the selected link.");
    }
  }
}

async function openExternalUrl(url: string) {
  if (Platform.isDesktopApp) {
    const electron = require("electron");
    await electron.shell.openExternal(url);
    return;
  }

  window.open(url, "_blank");
}
