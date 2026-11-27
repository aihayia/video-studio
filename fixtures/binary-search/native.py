import json
from pathlib import Path

from manim import DOWN, LEFT, RIGHT, UP, Arrow, FadeIn, RoundedRectangle, Scene, Text, Transform, VGroup, config

from src.components.binary_search import trace_lower_bound


THEME = json.loads((Path(__file__).resolve().parents[2] / 'configs/themes/default.json').read_text())
KEYS = (3, 8, 12, 19, 24, 42, 42, 58)
config.background_color = THEME['background']


def label(value, *, size=32, color='text', code=False):
    return Text(value, font='Consolas' if code else 'Segoe UI', font_size=size, color=THEME[color])


class BinarySearch(Scene):
    target = 42
    title = 'Find the first 42'

    def construct(self):
        target = self.target
        trace = trace_lower_bound(KEYS, target)
        landscape = config.pixel_width > config.pixel_height
        self.camera.frame_width, self.camera.frame_height = (16, 9) if landscape else (9, 16)
        heading = label(self.title, size=44).move_to(UP * (3.2 if landscape else 5.9))
        subtitle = label('Binary search on sorted keys', size=27, color='primary').move_to(UP * (2.48 if landscape else 4.82))
        cells = VGroup()
        for index, key in enumerate(KEYS):
            border = RoundedRectangle(width=0.87, height=0.88, corner_radius=0.12,
                                      stroke_color=THEME['secondary'], fill_color='#172338', fill_opacity=1)
            value = label(str(key), size=28, code=True).move_to(border)
            subscript = label(str(index), size=21, color='muted', code=True).next_to(border, DOWN, buff=0.18)
            cells.add(VGroup(border, value, subscript))
        array_position = LEFT * 3.05 + UP * 0.15 if landscape else UP * 1.55
        state_position = RIGHT * 4.1 if landscape else UP * 0
        cells.arrange(buff=0.12).move_to(array_position)
        window = label(f'Search [0, {len(KEYS)})', size=32, code=True).move_to(
            state_position + UP * (0.95 if landscape else -0.6)
        )
        note = label(f'Target {target}', color='primary').move_to(state_position + DOWN * (0.38 if landscape else 2.05))
        result_position = state_position + DOWN * (1.45 if landscape else 3.45)
        self.add(heading, subtitle, cells, window, note)
        self.wait(4)

        for step in trace.steps:
            probe, lo, hi = step.mid, step.lo, step.hi
            value = KEYS[probe]
            if lo == hi:
                explanation = f'Bounds meet at index {lo}.'
            elif value < target:
                explanation = f'{value} < {target}. Move right.'
            else:
                comparison = '=' if value == target else '>'
                explanation = f'{value} {comparison} {target}. Check earlier keys.'
            selected = cells[probe][0]
            self.play(selected.animate.set_stroke(THEME['highlight'], width=5),
                      Transform(note, label(explanation, size=28, color='highlight').move_to(note)), run_time=0.8)
            self.wait(0.8)
            confirmed = trace.insertion_index if lo == hi and trace.found else None
            discarded = [cell.animate.set_opacity(0.25) for index, cell in enumerate(cells)
                         if not lo <= index < hi and index != confirmed]
            next_window = label(f'Search [{lo}, {hi})', size=32, code=True).move_to(window)
            self.play(Transform(window, next_window), *discarded, run_time=0.8)
            if lo == hi:
                result = f'First {target}: index {trace.insertion_index}' if trace.found else f'{target} is absent'
                reveal = FadeIn(label(result, size=35, color='primary').move_to(result_position))
                if confirmed is None:
                    neighbors = (cells[lo - 1], cells[lo])
                    for neighbor in neighbors:
                        neighbor[0].set_stroke(THEME['secondary'], width=4)
                    gap = (neighbors[0][0].get_right() + neighbors[1][0].get_left()) / 2
                    marker = Arrow(gap + UP * 1.55, gap + UP * 0.57, buff=0, color=THEME['primary'])
                    detail = label(f'Insertion point: index {lo}', size=26, color='primary').next_to(
                        result_position, DOWN, buff=0.56
                    )
                    self.play(*(neighbor.animate.set_opacity(1) for neighbor in neighbors),
                              reveal, FadeIn(marker), FadeIn(detail), run_time=0.6)
                else:
                    match = cells[confirmed]
                    match.set_opacity(1)
                    self.play(match[0].animate.set_stroke(THEME['primary'], width=5),
                              reveal, run_time=0.6)
                self.wait(1)
            else:
                self.wait(1.6)


class BinarySearchMiss(BinarySearch):
    target = 30
    title = 'When the key is absent'
