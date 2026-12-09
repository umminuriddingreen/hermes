"""Interactive markdown rendering with clickable blocks for expansion."""

import logging
import re
from typing import Optional

logger = logging.getLogger(__name__)


class MarkdownBlock:
    """Represents a block in rendered markdown that can be clicked for explanation."""
    
    def __init__(self, block_type: str, content: str, start_line: int, end_line: int, 
                 explanation: Optional[str] = None):
        self.block_type = block_type  # 'heading', 'code', 'list', 'paragraph', 'table', etc.
        self.content = content
        self.start_line = start_line
        self.end_line = end_line
        self.explanation = explanation
        self.expanded = False
    
    def __repr__(self):
        return f"MarkdownBlock({self.block_type}, lines {self.start_line}-{self.end_line})"


def parse_markdown_blocks(text: str) -> list[MarkdownBlock]:
    """Parse markdown text into blocks for interactive rendering.
    
    Returns list of MarkdownBlock objects with position information.
    """
    blocks = []
    lines = text.split('\n')
    i = 0
    
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        
        # Heading
        if stripped.startswith('#'):
            level = len(stripped) - len(stripped.lstrip('#'))
            content = stripped.lstrip('#').strip()
            blocks.append(MarkdownBlock('heading', content, i, i, 
                                      f"Heading level {level}: {content}"))
            i += 1
        
        # Code block
        elif stripped.startswith('```'):
            start = i
            lang = stripped[3:].strip() or 'text'
            i += 1
            while i < len(lines) and not lines[i].strip().startswith('```'):
                i += 1
            end = i
            content = '\n'.join(lines[start+1:end])
            blocks.append(MarkdownBlock('code', content, start, end,
                                      f"Code block ({lang}): {len(content.split(chr(10)))} lines"))
            i += 1  # Skip closing ```
        
        # List
        elif stripped.startswith('- ') or stripped.startswith('* ') or re.match(r'^\d+\.', stripped):
            start = i
            while i < len(lines) and (lines[i].strip().startswith(('- ', '* ')) or 
                                     re.match(r'^\d+\.', lines[i].strip())):
                i += 1
            end = i - 1
            content = '\n'.join(lines[start:end+1])
            blocks.append(MarkdownBlock('list', content, start, end,
                                      f"List with {end-start+1} items"))
        
        # Table
        elif '|' in stripped and i + 1 < len(lines) and '---' in lines[i+1]:
            start = i
            while i < len(lines) and '|' in lines[i]:
                i += 1
            end = i - 1
            content = '\n'.join(lines[start:end+1])
            blocks.append(MarkdownBlock('table', content, start, end,
                                      f"Table with {end-start+1} rows"))
        
        # Paragraph
        elif stripped:
            start = i
            while i < len(lines) and lines[i].strip() and not lines[i].strip().startswith(('#', '```', '- ', '* ')):
                i += 1
            end = i - 1
            content = '\n'.join(lines[start:end+1])
            blocks.append(MarkdownBlock('paragraph', content, start, end))
        
        else:
            i += 1
    
    return blocks


def render_markdown_with_blocks(text: str) -> tuple:
    """Render markdown text and return (rendered_output, blocks, block_positions).
    
    Returns:
        - rendered_output: The rendered markdown string
        - blocks: List of MarkdownBlock objects
        - block_positions: Dict mapping block index to (start_line, end_line) in rendered output
    """
    from rich.console import Console
    from rich.markdown import Markdown
    from rich.panel import Panel
    import io
    
    # Parse blocks from original text
    blocks = parse_markdown_blocks(text)
    
    # Render with rich
    console = Console(file=io.StringIO(), force_terminal=True, width=80)
    md = Markdown(text)
    console.print(md)
    rendered = console.file.getvalue()
    
    # TODO: Calculate block positions in rendered output
    # This is complex because rich may reflow text
    block_positions = {i: (b.start_line, b.end_line) for i, b in enumerate(blocks)}
    
    return rendered, blocks, block_positions


def get_block_at_position(blocks: list[MarkdownBlock], line_number: int) -> Optional[MarkdownBlock]:
    """Find which block contains the given line number."""
    for block in blocks:
        if block.start_line <= line_number <= block.end_line:
            return block
    return None


def format_block_explanation(block: MarkdownBlock) -> str:
    """Format a block's explanation for display."""
    if not block.explanation:
        block.explanation = f"{block.block_type.title()} block ({block.end_line - block.start_line + 1} lines)"
    
    return f"\n💡 {block.explanation}\n"