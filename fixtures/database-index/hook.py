import json
from pathlib import Path

from manim import DOWN, UP, Dot, FadeIn, Scene, Text, VGroup, config
from manimpango import list_fonts


THEME = json.loads((Path(__file__).resolve().parents[2] / 'configs/themes/default.json').read_text())
BACKGROUND = THEME['background']
PANEL = '#172338'
PRIMARY = THEME['primary']
ACCENT = THEME['highlight']
TEXT = THEME['text']
MUTED = THEME['muted']
SECONDARY = THEME['secondary']
FONTS = list_fonts()
FONT = 'Segoe UI' if 'Segoe UI' in FONTS else 'Liberation Sans'
MONO = 'Consolas' if 'Consolas' in FONTS else 'Liberation Mono'
config.frame_width = 9
config.frame_height = 16
config.background_color = BACKGROUND


def label(value, size=28, color=TEXT, *, code=False):
    return Text(value, font=MONO if code else FONT, font_size=size, color=color)


class Hook(Scene):
    def construct(self):
        self.hook()
        self.wait_until_time(5)

    def wait_until_time(self, seconds):
        remaining = round((seconds - self.renderer.time) * config.frame_rate)
        if remaining < 0:
            raise ValueError(f'Animation reached {self.renderer.time:.3f}s before the {seconds}s cue')
        if remaining:
            self.wait(remaining / config.frame_rate)

    def heading(self, descriptor, title):
        eyebrow = label(descriptor, 22, PRIMARY).move_to(UP * 6.72)
        heading = label(title, 41).move_to(UP * 5.86)
        self.add(eyebrow, heading)

    def hook(self):
        self.heading('DATABASE INDEXES', 'Find one order')
        grid = VGroup(*[Dot(radius=0.07, color=MUTED) for _ in range(99)])
        grid.arrange_in_grid(rows=9, cols=11, buff=0.45).move_to(UP * 0.65)
        target = grid[51]
        value = label('42', 45, PRIMARY, code=True).move_to(DOWN * 3.4)
        self.play(FadeIn(grid), run_time=0.8)
        self.wait(1.2)
        self.play(target.animate.set_color(PRIMARY).scale(2.5), FadeIn(value), run_time=1)
