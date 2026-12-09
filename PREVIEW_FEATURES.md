# HII CLI Preview Features — Implementation Summary

## Overview

Added interactive preview capabilities to the HII CLI for viewing images and markdown with block-by-block navigation.

## New Modules

### 1. `hii_cli/cli_terminal_preview.py`
**Purpose:** Terminal graphics detection and image display

**Features:**
- Detects terminal graphics capabilities (kitty, iTerm2, sixel, Windows Terminal)
- Inline image display when terminal supports it
- External viewer fallback (xdg-open, open, start)
- Supports PNG, JPEG, GIF, WebP, BMP, TIFF formats

**Key functions:**
- `detect_terminal_graphics()` — probe terminal capabilities
- `display_image_inline()` — show image inline if supported
- `open_in_external_viewer()` — fallback to system viewer
- `display_image()` — main entry point, tries inline then external

### 2. `hii_cli/cli_markdown_preview.py`
**Purpose:** Markdown block parsing and exploration

**Features:**
- Parses markdown into semantic blocks (headings, code, lists, tables, paragraphs)
- Tracks block positions for navigation
- Generates block explanations
- Supports nested structures

**Key classes/functions:**
- `MarkdownBlock` — represents a parsed block with type, content, position
- `parse_markdown_blocks()` — extract blocks from markdown text
- `get_block_at_position()` — find block by line number
- `format_block_explanation()` — generate human-readable block description

### 3. `hii_cli/cli_interactive_preview.py`
**Purpose:** Interactive viewer with keyboard navigation

**Features:**
- Block-by-block markdown navigation
- Keyboard controls (arrows, E for explain, Q to quit)
- Image viewer with inline/external display
- Mouse support foundation (for future click-to-explain)

**Key classes:**
- `InteractiveImageViewer` — image display wrapper
- `MarkdownExplorer` — block navigation and rendering
- `InteractivePreviewApp` — full interactive application

## New Command

### `/preview`

**Usage:**
```
/preview <path>           # Auto-detect by extension
/preview last             # Preview last assistant message
/preview img <path>       # Force image mode
/preview md <path|last>   # Force markdown mode
```

**Examples:**
```
/preview sample.md           # Preview markdown file
/preview image.png           # Preview image file
/preview last                # Preview last assistant response
/preview md last             # Explicit markdown mode
/preview img screenshot.png  # Explicit image mode
```

**Integration:**
- Registered in `hii_cli/commands.py` command catalog
- Auto-dispatched via `_handle_preview_command` in `CLICommandsSessionToolsMixin`
- Works with existing CLI infrastructure

## Keyboard Controls (Markdown Explorer)

- `←` / `h` — previous block
- `→` / `l` — next block
- `e` — toggle explanation for current block
- `q` / `Esc` — quit viewer

## Terminal Graphics Support

**Inline display (when available):**
- **Kitty** — full support via kitty graphics protocol
- **iTerm2** — full support via inline image protocol
- **WezTerm** — sixel support
- **Windows Terminal** — external viewer fallback (limited inline support)

**External viewers (fallback):**
- Windows: default system viewer (`os.startfile`)
- macOS: `open` command
- Linux: `xdg-open`, `feh`, or `eog`

## File Support

**Images:**
- PNG, JPEG, GIF, WebP, BMP, TIFF

**Markdown:**
- `.md`, `.markdown`, `.txt` files
- Inline text from assistant messages

## Testing

**Test file:** `test_preview.py`
```bash
python test_preview.py
```

**Verifies:**
- Markdown block parsing
- Block navigation
- Terminal capability detection
- Block rendering

## Sample File

**`sample.md`** — demonstrates various markdown elements:
- Headings (h1, h2)
- Bold and italic text
- Code blocks
- Lists
- Tables

## Future Enhancements

1. **Mouse click-to-explain** — click on blocks to expand explanations
2. **Image annotations** — draw on images before sending
3. **Markdown export** — save rendered blocks to file
4. **Syntax highlighting** — enhanced code block rendering
5. **Table sorting** — interactive table manipulation
6. **Search within blocks** — find text across blocks

## Architecture

```
User types /preview
    ↓
CLI dispatches to _handle_preview_command
    ↓
Detects file type or uses 'last' message
    ↓
Routes to:
  - Image: InteractiveImageViewer
  - Markdown: MarkdownExplorer
    ↓
For markdown:
  - Parse blocks with parse_markdown_blocks()
  - Render with rich markdown
  - Navigate with keyboard controls
  - Show explanations on demand
```

## Dependencies

- `prompt_toolkit` (already in project) — terminal UI
- `rich` (already in project) — markdown rendering
- Standard library: `base64`, `subprocess`, `pathlib`

No new external dependencies added.

## Files Changed

**New:**
- `hii_cli/cli_terminal_preview.py` (187 lines)
- `hii_cli/cli_markdown_preview.py` (156 lines)
- `hii_cli/cli_interactive_preview.py` (237 lines)
- `test_preview.py` (76 lines)
- `sample.md` (30 lines)

**Modified:**
- `hii_cli/commands.py` — added preview command
- `hii_cli/cli_commands_session_tools.py` — added handler + import

## Commit

```
commit 318e36b00c
Author: HII Agent <agent@hii.local>

Add interactive preview features for images and markdown
```

## Status

✅ **Complete and committed**

Features are ready to use. The `/preview` command is available in the CLI and can:
- Display images inline (when terminal supports) or via external viewer
- Navigate markdown blocks with keyboard controls
- Show block explanations on demand
- Preview last assistant message

## Usage Example

```bash
# Start HII CLI
hii

# In the CLI:
/preview sample.md
/preview last
/preview img screenshot.png
```