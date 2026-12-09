#!/usr/bin/env python
"""Test the new preview features."""

import sys
from pathlib import Path

# Add repo to path
sys.path.insert(0, str(Path(__file__).parent))

from hii_cli.cli_markdown_preview import parse_markdown_blocks
from hii_cli.cli_interactive_preview import MarkdownExplorer
from hii_cli.cli_terminal_preview import detect_terminal_graphics

def test_markdown_parsing():
    """Test markdown block parsing."""
    md = """# Test Document

This is a paragraph with **bold** and *italic* text.

## Code Example

```python
def hello():
    print("world")
    return 42
```

## List

- First item
- Second item
- Third item

| Column 1 | Column 2 |
|----------|----------|
| Row 1    | Data     |
"""

    blocks = parse_markdown_blocks(md)
    print(f"✓ Parsed {len(blocks)} blocks from markdown:")
    for b in blocks:
        print(f"  {b}")
    
    return blocks

def test_markdown_explorer():
    """Test markdown explorer navigation."""
    md = "# Title\n\nParagraph.\n\n```code\nblock\n```"
    explorer = MarkdownExplorer(md)
    
    print(f"\n✓ MarkdownExplorer initialized with {len(explorer.blocks)} blocks")
    
    # Test navigation
    explorer.next_block()
    print(f"  After next_block(): current={explorer.current_block}")
    
    explorer.prev_block()
    print(f"  After prev_block(): current={explorer.current_block}")
    
    explorer.toggle_explanation()
    print(f"  After toggle_explanation(): showing={explorer.showing_explanation}")
    
    # Test rendering
    rendered = explorer.render_block(0)
    print(f"\n  Rendered block 0:\n{rendered[:200]}...")

def test_terminal_detection():
    """Test terminal capability detection."""
    caps = detect_terminal_graphics()
    print(f"\n✓ Terminal capabilities:")
    print(f"  Inline support: {caps['inline']}")
    print(f"  Protocol: {caps['protocol']}")
    print(f"  External viewer: {caps['external_viewer']}")

if __name__ == "__main__":
    print("=" * 60)
    print("Testing hii CLI Preview Features")
    print("=" * 60)
    
    test_markdown_parsing()
    test_markdown_explorer()
    test_terminal_detection()
    
    print("\n" + "=" * 60)
    print("All tests passed! ✓")
    print("=" * 60)