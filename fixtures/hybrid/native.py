import json
from pathlib import Path

from manim import Circle, Dot, ORIGIN, RIGHT, Rotate, Scene, TAU, VGroup, linear


THEME = json.loads((Path(__file__).resolve().parents[2] / 'configs/themes/default.json').read_text())


class HybridNative(Scene):
    def construct(self):
        ring = Circle(radius=0.9, color=THEME['primary'], stroke_width=8)
        marker = Dot(RIGHT * 0.9, radius=0.17, color=THEME['primary'])
        self.add(ring, marker)
        self.play(Rotate(VGroup(ring, marker), TAU * 3, about_point=ORIGIN), run_time=12, rate_func=linear)
