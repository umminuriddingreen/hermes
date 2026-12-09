"""Interactive preview modes for terminal: image viewer, markdown explorer, block explanations."""

import logging
import sys
from pathlib import Path
from typing import Optional

from prompt_toolkit.application import Application
from prompt_toolkit.key_binding import KeyBindings
from prompt_toolkit.layout import Layout, Window
from prompt_toolkit.layout.containers import HSplit, VSplit
from prompt_toolkit.layout.screen import Char
from prompt_toolkit.widgets import Frame, Label

from hii_cli.cli_terminal_preview import display_image, detect_terminal_graphics
from hii_cli.cli_markdown_preview import parse_markdown_blocks, get_block_at_position, format_block_explanation

logger = logging.getLogger(__name__)


class InteractiveImageViewer:
    """Interactive image viewer with navigation and metadata."""
    
    def __init__(self, image_path: Path):
        self.image_path = image_path
        self.app: Optional[Application] = None
        
    def show(self):
        """Display image and return to caller."""
        # Try inline display first
        if display_image(self.image_path, prefer_inline=True):
            return
        
        # Fall back to external viewer
        from hii_cli.cli_terminal_preview import open_in_external_viewer
        open_in_external_viewer(self.image_path)


class MarkdownExplorer:
    """Interactive markdown explorer with block-by-block navigation."""
    
    def __init__(self, markdown_text: str):
        self.markdown_text = markdown_text
        self.blocks = parse_markdown_blocks(markdown_text)
        self.current_block = 0
        self.showing_explanation = False
        
    def render_block(self, block_index: int) -> str:
        """Render a specific block with optional explanation."""
        if block_index < 0 or block_index >= len(self.blocks):
            return ""
        
        block = self.blocks[block_index]
        
        # Render the block content
        from rich.console import Console
        from rich.markdown import Markdown
        import io
        
        console = Console(file=io.StringIO(), force_terminal=True, width=80)
        
        # Show block type indicator
        console.print(f"[dim]── {block.block_type.upper()} ──[/dim]")
        console.print()
        
        # Render content
        if block.block_type == 'code':
            console.print(f"```{block.content}```")
        else:
            console.print(Markdown(block.content))
        
        # Show explanation if expanded
        if self.showing_explanation:
            console.print()
            console.print(format_block_explanation(block))
        
        return console.file.getvalue()
    
    def next_block(self):
        """Move to next block."""
        if self.current_block < len(self.blocks) - 1:
            self.current_block += 1
            self.showing_explanation = False
    
    def prev_block(self):
        """Move to previous block."""
        if self.current_block > 0:
            self.current_block -= 1
            self.showing_explanation = False
    
    def toggle_explanation(self):
        """Toggle explanation for current block."""
        self.showing_explanation = not self.showing_explanation


class InteractivePreviewApp:
    """Full interactive preview application with mouse support."""
    
    def __init__(self):
        self.mode = None  # 'image', 'markdown', 'explorer'
        self.image_viewer: Optional[InteractiveImageViewer] = None
        self.markdown_explorer: Optional[MarkdownExplorer] = None
        self.app: Optional[Application] = None
        
    def show_image(self, image_path: Path):
        """Show image in interactive viewer."""
        self.mode = 'image'
        self.image_viewer = InteractiveImageViewer(image_path)
        self.image_viewer.show()
    
    def show_markdown(self, markdown_text: str):
        """Show markdown in interactive explorer."""
        self.mode = 'markdown'
        self.markdown_explorer = MarkdownExplorer(markdown_text)
        self._run_markdown_explorer()
    
    def _run_markdown_explorer(self):
        """Run the interactive markdown explorer."""
        if not self.markdown_explorer:
            return
            
        explorer = self.markdown_explorer
        
        def create_layout():
            """Create layout with block content and controls."""
            content = explorer.render_block(explorer.current_block)
            
            # Build hint text
            hints = [
                f"Block {explorer.current_block + 1}/{len(explorer.blocks)}",
                "← → navigate | E explain | Q quit"
            ]
            hint_text = " | ".join(hints)
            
            from prompt_toolkit.layout.containers import HSplit, Window
            from prompt_toolkit.layout.controls import FormattedTextControl
            from prompt_toolkit.formatted_text import HTML
            
            content_control = FormattedTextControl(content)
            hint_control = FormattedTextControl(hint_text)
            
            return HSplit([
                Window(content=content_control, dont_extend_height=True),
                Window(content=hint_control, height=1, style='reverse'),
            ])
        
        # Key bindings
        kb = KeyBindings()
        
        @kb.add('right')
        @kb.add('l')
        def _(event):
            explorer.next_block()
            event.app.invalidate()
        
        @kb.add('left')
        @kb.add('h')
        def _(event):
            explorer.prev_block()
            event.app.invalidate()
        
        @kb.add('e')
        def _(event):
            explorer.toggle_explanation()
            event.app.invalidate()
        
        @kb.add('q')
        @kb.add('escape')
        def _(event):
            event.app.exit()
        
        # Create and run app
        self.app = Application(
            layout=create_layout(),
            key_bindings=kb,
            full_screen=True,
            mouse_support=True,
        )
        
        self.app.run()


def preview_image_interactive(image_path: Path):
    """Entry point: show image in interactive viewer."""
    app = InteractivePreviewApp()
    app.show_image(image_path)


def preview_markdown_interactive(markdown_text: str):
    """Entry point: show markdown in interactive explorer."""
    app = InteractivePreviewApp()
    app.show_markdown(markdown_text)