import json
import math
from pathlib import Path

from manim import (
    DOWN, LEFT, RIGHT, UP, Arrow, Create, Dot, FadeIn, Indicate, Line, RoundedRectangle,
    Scene, Text, Transform, VGroup, VMobject, config,
)


THEME = json.loads((Path(__file__).resolve().parents[2] / 'configs/themes/default.json').read_text())
BACKGROUND = THEME['background']
PANEL = '#172338'
PRIMARY = THEME['primary']
ACCENT = THEME['highlight']
TEXT = THEME['text']
MUTED = THEME['muted']
SECONDARY = THEME['secondary']
FONT = 'Segoe UI'
MONO = 'Consolas'
ORDERS = (73, 12, 42, 81, 18, 55, 37, 65, 29)
TOTALS = ('19.50', '36.00', '84.00', '18.90', '60.00', '11.25', '42.00', '29.90', '70.00')
config.frame_width = 9
config.frame_height = 16
config.background_color = BACKGROUND


def label(value, size=28, color=TEXT, *, code=False):
    return Text(value, font=MONO if code else FONT, font_size=size, color=color)


def panel(width, height, stroke=SECONDARY):
    return RoundedRectangle(
        width=width, height=height, corner_radius=THEME['corner_radius'],
        stroke_color=stroke, stroke_width=THEME['stroke_width'], fill_color=PANEL, fill_opacity=1,
    )


def card(value, width, height, color=TEXT, size=28):
    border = panel(width, height)
    return VGroup(border, label(value, size, color, code=True).move_to(border))


class DatabaseIndex(Scene):
    def construct(self):
        # At 15 fps, 0.2-second increments land on both whole frames and whole milliseconds.
        for end, scene in ((5, self.hook), (20, self.table_scan), (40, self.ordered_keys),
                           (65, self.index_lookup), (85, self.cost), (90, self.tradeoff)):
            self.clear()
            scene()
            self.wait_until_time(end)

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

    def query(self):
        sql = label('SELECT total FROM orders\nWHERE order_no = 42;', 28, code=True)
        query_panel = panel(7.65, 1.5).move_to(UP * 4.42)
        self.add(query_panel, sql.move_to(query_panel))

    def hook(self):
        self.heading('DATABASE INDEXES', 'Find one order')
        grid = VGroup(*[Dot(radius=0.07, color=MUTED) for _ in range(99)])
        grid.arrange_in_grid(rows=9, cols=11, buff=0.45).move_to(UP * 0.65)
        target = grid[51]
        value = label('42', 45, PRIMARY, code=True).move_to(DOWN * 3.4)
        self.play(FadeIn(grid), run_time=0.8)
        self.wait(1.2)
        self.play(target.animate.set_color(PRIMARY).scale(2.5), FadeIn(value), run_time=1)

    def table_scan(self):
        self.heading('LOOKUP 1', 'Sequential scan')
        self.query()
        self.add(label('order_no               total', 23, MUTED, code=True).move_to(UP * 3.07))
        rows = VGroup(*[card(f'{order:<10}  {total:>6}', 6.9, 0.64, size=25)
                        for order, total in zip(ORDERS, TOTALS)])
        rows.arrange(DOWN, buff=0.13).next_to(UP * 2.76, DOWN, buff=0)
        self.add(rows)
        self.wait_until_time(8.6)  # A sequential scan reads through the table.
        cursor = panel(6.9, 0.64, ACCENT).set_fill(opacity=0).move_to(rows[0])
        self.play(Create(cursor), run_time=0.6)
        for index in range(1, len(rows)):
            if index == 1:
                self.wait_until_time(10.8)  # And checks each row.
            self.play(cursor.animate.move_to(rows[index]), run_time=0.8 if index <= 2 else 0.6)
            if ORDERS[index] == 42:
                self.wait_until_time(12.8)  # It finds our order here.
                self.play(rows[index][0].animate.set_fill(PRIMARY, opacity=0.18).set_stroke(PRIMARY), run_time=0.6)
                self.wait_until_time(14.8)  # Then keeps going to check for other matches.
        self.remove(cursor)
        self.play(FadeIn(label('Result  84.00', 31, PRIMARY, code=True).move_to(DOWN * 5.45)), run_time=0.8)

    def tree(self):
        root = card('37  |  65', 3.75, 1.05, PRIMARY, 34).move_to(UP * 2.95)
        leaves = VGroup(*[card(keys, 2.32, 0.94, TEXT, 23)
                          for keys in ('12 18 29', '37 42 55', '65 73 81')])
        leaves.arrange(RIGHT, buff=0.22).move_to(UP * 0.3)
        links = VGroup(*[Line(root.get_bottom(), leaf.get_top(), stroke_width=3, color=SECONDARY) for leaf in leaves])
        intervals = VGroup(*[label(value, 22, MUTED, code=True).next_to(leaf, DOWN, buff=0.2)
                             for leaf, value in zip(leaves, ('<37', '37–64', '≥65'))])
        return root, leaves, links, intervals

    def ordered_keys(self):
        self.heading('THE INDEX', 'Ordered keys')
        table = card('73 12 42 81 18 55 37 65 29', 7.65, 0.9, MUTED, 25).move_to(DOWN * 3.85)
        self.add(table, label('Table order', 23, MUTED).next_to(table, UP))
        self.wait_until_time(20.2)
        copy = table[1].copy()
        self.add(copy)
        sorted_keys = label('12 18 29 37 42 55 65 73 81', 25, PRIMARY, code=True).move_to(UP * 0.3)
        self.play(Transform(copy, sorted_keys), run_time=2)
        self.wait_until_time(24.8)  # Think of it as a tree of pages.
        root, leaves, links, intervals = self.tree()
        self.play(Transform(copy, leaves), run_time=1.6)
        self.remove(copy)
        self.add(leaves)
        self.wait_until_time(27.4)  # The keys at the top tell us which page to try next.
        self.play(FadeIn(root), Create(links), FadeIn(intervals), run_time=1.2)
        self.play(FadeIn(label('Root page', 23, MUTED).next_to(root, UP)), run_time=0.8)
        self.wait_until_time(31.4)  # At the leaves, the entries point back to rows.
        self.play(FadeIn(label('Leaf entries point to rows', 27, PRIMARY).move_to(DOWN * 1.65)), run_time=1.2)

    def index_lookup(self):
        self.heading('LOOKUP 2', 'B-tree lookup')
        self.query()
        root, leaves, links, intervals = self.tree()
        row = card('42', 5.1, 0.95, PRIMARY, 32).move_to(DOWN * 4.2)
        self.add(links, root, leaves, intervals)
        self.wait_until_time(40.2)
        self.play(Indicate(root, color=PRIMARY), run_time=1)
        self.wait_until_time(45.8)  # Follow the middle branch.
        self.play(links[1].animate.set_stroke(PRIMARY, width=6), leaves[1][0].animate.set_stroke(PRIMARY), run_time=1)
        self.wait_until_time(48.4)  # In that leaf, find forty-two.
        key = card('42', 1.05, 0.9, PRIMARY, 33).move_to(DOWN * 1.65)
        self.play(FadeIn(key), run_time=0.8)
        self.wait_until_time(50.6)  # Follow its row reference back to the table.
        arrow = Arrow(key.get_bottom(), row.get_top(), buff=0.12, color=PRIMARY)
        self.play(Create(arrow), FadeIn(row), run_time=1.2)
        self.add(label('Table row', 24, MUTED).next_to(row, DOWN, buff=0.25))
        self.wait_until_time(54)  # That's where we read the total.
        total = label('42  →  84.00', 32, PRIMARY, code=True).move_to(row)
        self.play(Transform(row[1], total), run_time=0.8)
        self.wait_until_time(56.4)  # The other branches can stay untouched.
        outer_branches = VGroup(leaves[0], leaves[2], links[0], links[2], intervals[0], intervals[2])
        self.play(outer_branches.animate.set_opacity(0.3), run_time=1)

    def cost(self):
        self.heading('SIMPLIFIED GROWTH', 'How work grows')
        origin = LEFT * 3.4 + DOWN * 2.6
        horizontal = Arrow(origin, origin + RIGHT * 6.9, buff=0, color=MUTED)
        vertical = Arrow(origin, origin + UP * 6.25, buff=0, color=MUTED)
        self.add(horizontal, vertical, label('Work', 23, MUTED).next_to(vertical, UP),
                 label('Number of rows', 23, MUTED).next_to(horizontal, DOWN))
        scan = Line(origin + RIGHT * 0.25 + UP * 0.25, origin + RIGHT * 6.2 + UP * 5.2, color=ACCENT)
        curve = VMobject(color=PRIMARY)
        curve.set_points_as_corners([origin + RIGHT * (0.25 + i * 0.12) + UP * (0.15 + 0.7 * math.log1p(i / 8))
                                     for i in range(51)])
        self.wait_until_time(65.2)
        self.play(Create(scan), FadeIn(label('Scan  O(n)', 28, ACCENT).move_to(RIGHT * 1.8 + UP * 3.05)), run_time=2.4)
        self.wait_until_time(69.8)  # For a single key, a B-tree typically adds levels slowly.
        self.play(Create(curve), FadeIn(label('Tree descent  O(log n)', 26, PRIMARY).move_to(RIGHT * 1.35 + DOWN * 1.95)), run_time=2.4)
        self.wait_until_time(79.8)  # The database may still choose a sequential scan.
        self.play(FadeIn(label('Many matches? A scan may win.', 27).move_to(DOWN * 4.8)), run_time=1)

    def tradeoff(self):
        self.heading('THE TRADE-OFF', 'What indexes cost')
        benefit = card('Faster lookups', 7.2, 1.4, PRIMARY, 38).move_to(UP * 1.38)
        cost = card('Storage + write work', 7.2, 1.4, ACCENT, 33).move_to(DOWN * 1.08)
        self.wait_until_time(85.2)
        self.play(FadeIn(benefit), run_time=0.6)
        self.wait_until_time(87.4)
        self.play(FadeIn(cost), run_time=0.8)
