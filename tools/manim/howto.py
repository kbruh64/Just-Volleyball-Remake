"""
Spike Beach - animated "How to play" clip, made with Manim Community.

    python tools/manim/render_howto.py      (renders and copies to public/howto.mp4)

A side-on diagram of the court: the three-touch play (pass -> set -> spike) drawn as real ballistic arcs
using the game's own gravity, then the timing meter that grades every touch, then blocking.
"""
import numpy as np
from manim import (
    Scene, VGroup, Line, Circle, Dot, Text, RoundedRectangle, Rectangle, Arrow, ParametricFunction,
    Create, FadeIn, FadeOut, Write, MoveAlongPath, GrowFromCenter, Indicate, Flash, Transform, AnimationGroup,
    LaggedStart, rate_functions, config, UP, DOWN, LEFT, RIGHT, ORIGIN, WHITE, BLACK,
)

config.background_color = "#123a5c"

SAND = "#e9d3a2"
CORAL = "#ff5a4e"
LAGOON = "#1fb5a6"
YELLOW = "#ffe14d"
GREEN = "#3dff7a"
NAVY = "#1b2340"
G = 13.0  # same arcade gravity as the game
S = 0.42  # metres -> scene units
GROUND = -2.4


def P(x, y):
    """court coordinates (metres, x along the court, y up) -> scene point"""
    return np.array([x * S, GROUND + y * S, 0])


def arc(p0, p1, apex):
    """ballistic arc through p0 -> p1 reaching `apex` metres, exactly like launchApex() in the game"""
    (x0, y0), (x1, y1) = p0, p1
    H = max(apex, y0 + 0.15, y1 + 0.15)
    vy = np.sqrt(2 * G * (H - y0))
    T = vy / G + np.sqrt(2 * (H - y1) / G)
    vx = (x1 - x0) / T
    return ParametricFunction(lambda t: P(x0 + vx * t, y0 + vy * t - 0.5 * G * t * t), t_range=[0, T, T / 60]), T


def line_shot(p0, p1):
    return Line(P(*p0), P(*p1))


def athlete(x, color, jump=0.0, arms_up=False):
    base = P(x, jump)
    head = Circle(radius=0.14, color=color, fill_opacity=1).move_to(base + UP * 0.78)
    body = Line(base + UP * 0.62, base + UP * 0.3, color=color, stroke_width=9)
    legs = VGroup(Line(base + UP * 0.3, base + LEFT * 0.1, color=color, stroke_width=7),
                  Line(base + UP * 0.3, base + RIGHT * 0.1, color=color, stroke_width=7))
    if arms_up:
        arms = VGroup(Line(base + UP * 0.58, base + UP * 1.0 + LEFT * 0.08, color=color, stroke_width=6),
                      Line(base + UP * 0.58, base + UP * 1.0 + RIGHT * 0.08, color=color, stroke_width=6))
    else:
        arms = VGroup(Line(base + UP * 0.58, base + UP * 0.38 + RIGHT * 0.22, color=color, stroke_width=6),
                      Line(base + UP * 0.58, base + UP * 0.36 + RIGHT * 0.2, color=color, stroke_width=6))
    return VGroup(head, body, legs, arms)


def key(label, color=WHITE):
    box = RoundedRectangle(width=0.55, height=0.5, corner_radius=0.1, fill_color=WHITE, fill_opacity=1, stroke_width=0)
    t = Text(label, font_size=24, color=NAVY, weight="BOLD").move_to(box)
    return VGroup(box, t)


def caption(num, title, sub, color):
    n = Text(num, font_size=46, color=color, weight="BOLD")
    t = Text(title, font_size=38, color=WHITE, weight="BOLD").next_to(n, RIGHT, buff=0.25)
    s = Text(sub, font_size=24, color="#d6e4f0").next_to(VGroup(n, t), DOWN, buff=0.15, aligned_edge=LEFT)
    return VGroup(n, t, s).to_corner(UP + LEFT, buff=0.5)


class HowToPlay(Scene):
    def construct(self):
        # ---------------------------------------------------------- court
        sand = Rectangle(width=16 * S + 1.6, height=0.5, fill_color=SAND, fill_opacity=1, stroke_width=0)
        sand.move_to(P(0, 0) + DOWN * 0.25)
        net = VGroup(Line(P(0, 0), P(0, 2.35), color=WHITE, stroke_width=5),
                     Line(P(0, 1.35), P(0, 2.35), color="#aab", stroke_width=14, stroke_opacity=0.45))
        lines = VGroup(*[Line(P(x, 0), P(x, 0.12), color="#1f5fd6", stroke_width=6) for x in (-8, 8)])
        title = Text("HOW TO PLAY", font_size=56, color=YELLOW, weight="BOLD").to_edge(UP, buff=0.4)
        self.play(FadeIn(sand), Create(net), FadeIn(lines), Write(title), run_time=1.0)
        you = athlete(-5.5, CORAL)
        mate = athlete(-1.5, CORAL)
        foe1, foe2 = athlete(2.0, LAGOON), athlete(5.5, LAGOON)
        self.play(LaggedStart(*[FadeIn(a, shift=UP * 0.2) for a in (you, mate, foe1, foe2)], lag_ratio=0.15), run_time=0.8)
        self.play(FadeOut(title), run_time=0.3)

        ball = Circle(radius=0.11, color=YELLOW, fill_color=YELLOW, fill_opacity=1)

        # ---------------------------------------------------------- serve comes in
        incoming, _ = arc((6.5, 3.0), (-5.2, 0.85), 4.2)
        incoming.set_stroke(LAGOON, 3, opacity=0.6)
        ring = Circle(radius=0.22, color=YELLOW, stroke_width=5).stretch(0.35, 1).move_to(P(-5.2, 0.02))
        cap = caption("1", "PASS", "Run to the yellow ring, press J just before the ball arrives", YELLOW)
        cap.add(key("J").next_to(cap[1], RIGHT, buff=0.3))
        self.play(FadeIn(cap), Create(incoming), GrowFromCenter(ring), run_time=0.9)
        ball.move_to(incoming.get_start())
        self.add(ball)
        self.play(MoveAlongPath(ball, incoming), run_time=1.1, rate_func=rate_functions.linear)
        self.play(Flash(ball, color=YELLOW, flash_radius=0.35), run_time=0.35)

        pass_arc, _ = arc((-5.2, 0.85), (-1.6, 2.1), 4.6)
        pass_arc.set_stroke(YELLOW, 5)
        self.play(Create(pass_arc), MoveAlongPath(ball, pass_arc), run_time=1.1, rate_func=rate_functions.linear)
        self.play(FadeOut(ring), FadeOut(incoming), run_time=0.2)

        # ---------------------------------------------------------- set
        cap2 = caption("2", "SET", "Your partner sets it high near the net for you", WHITE)
        set_arc, _ = arc((-1.6, 2.1), (-1.1, 3.3), 5.1)
        set_arc.set_stroke(WHITE, 5)
        pad = Circle(radius=0.3, color=WHITE, stroke_width=5).stretch(0.35, 1).move_to(P(-1.4, 0.02))
        self.play(Transform(cap, cap2), run_time=0.4)
        you_run = athlete(-1.4, CORAL)
        self.play(Create(set_arc), MoveAlongPath(ball, set_arc), Transform(you, you_run), GrowFromCenter(pad),
                  run_time=1.3, rate_func=rate_functions.linear)

        # ---------------------------------------------------------- spike
        cap3 = caption("3", "SPIKE", "Pad flashes green: K to jump, then J at the top", GREEN)
        cap3.add(VGroup(key("K"), key("J")).arrange(RIGHT, buff=0.15).next_to(cap3[1], RIGHT, buff=0.3))
        self.play(Transform(cap, cap3), pad.animate.set_color(GREEN).set_fill(GREEN, opacity=0.4), run_time=0.4)
        you_jump = athlete(-1.4, CORAL, jump=1.0, arms_up=True)
        self.play(Transform(you, you_jump), run_time=0.3)
        spike = line_shot((-1.1, 3.4), (5.0, 0.19))
        spike.set_stroke(CORAL, 7)
        self.play(Flash(ball, color=CORAL, flash_radius=0.5, num_lines=14), run_time=0.25)
        self.play(Create(spike), MoveAlongPath(ball, spike), run_time=0.35, rate_func=rate_functions.rush_into)
        kill = Text("KILL!", font_size=72, color=YELLOW, weight="BOLD").move_to(P(5.0, 3.2))
        self.play(FadeIn(kill, scale=1.6), Flash(P(5.0, 0.2), color=SAND, flash_radius=0.6), run_time=0.45)
        self.wait(0.5)
        self.play(*[FadeOut(m) for m in (kill, spike, set_arc, pass_arc, pad, ball, cap)], Transform(you, athlete(-5.5, CORAL)),
                  run_time=0.5)

        # ---------------------------------------------------------- timing meter
        head = Text("TIMING GRADES EVERY TOUCH", font_size=40, color=WHITE, weight="BOLD").to_edge(UP, buff=0.5)
        zones = [("EARLY", "#ff6b5a", 1.6), ("GOOD", "#7dffb0", 1.3), ("PERFECT", YELLOW, 1.0), ("GOOD", "#7dffb0", 1.3), ("LATE", "#ff6b5a", 1.6)]
        bars = VGroup()
        for name, col, w in zones:
            r = Rectangle(width=w, height=0.6, fill_color=col, fill_opacity=0.9, stroke_width=0)
            r.add(Text(name, font_size=22, color=NAVY, weight="BOLD").move_to(r))
            bars.add(r)
        bars.arrange(RIGHT, buff=0.04).move_to(UP * 1.2)
        cursor = Arrow(UP * 0.6, DOWN * 0.1, color=WHITE, stroke_width=8, buff=0).next_to(bars, UP, buff=0.05).align_to(bars, LEFT)
        note = Text("PERFECT = faster, more accurate - EARLY / LATE = wild", font_size=24, color="#d6e4f0").next_to(bars, DOWN, buff=0.35)
        self.play(Write(head), FadeIn(bars, shift=UP * 0.2), FadeIn(note), run_time=0.8)
        self.add(cursor)
        self.play(cursor.animate.align_to(bars, RIGHT), run_time=1.2, rate_func=rate_functions.there_and_back)
        target = cursor.copy().move_to([bars[2].get_center()[0], cursor.get_center()[1], 0])
        self.play(Transform(cursor, target), run_time=0.5)
        self.play(Indicate(bars[2], color=WHITE, scale_factor=1.25), run_time=0.6)
        self.play(*[FadeOut(m) for m in (head, bars, cursor, note)], run_time=0.4)

        # ---------------------------------------------------------- block + dive
        capb = caption("", "BLOCK", "When they attack, stand at the net and press K", LAGOON)
        capb.add(key("K").next_to(capb[1], RIGHT, buff=0.3))
        self.play(FadeIn(capb), Transform(mate, athlete(-0.5, CORAL)), run_time=0.5)
        foe_jump = athlete(1.2, LAGOON, jump=1.0, arms_up=True)
        mate_jump = athlete(-0.5, CORAL, jump=0.9, arms_up=True)
        self.play(Transform(foe1, foe_jump), Transform(mate, mate_jump), run_time=0.35)
        ball.move_to(P(1.0, 3.4))
        self.add(ball)
        att = line_shot((1.0, 3.4), (0.0, 3.0))
        back = line_shot((0.0, 3.0), (2.5, 0.19))
        self.play(MoveAlongPath(ball, att), run_time=0.18, rate_func=rate_functions.linear)
        self.play(Flash(ball, color=CORAL, flash_radius=0.4), MoveAlongPath(ball, back), run_time=0.45)
        stuff = Text("STUFF BLOCK!", font_size=56, color=CORAL, weight="BOLD").move_to(P(3.0, 3.6))
        self.play(FadeIn(stuff, scale=1.5), run_time=0.35)
        self.wait(0.4)
        capd = caption("", "DIVE", "Can't reach it? L lunges for the ball", "#ffb36b")
        capd.add(key("L").next_to(capd[1], RIGHT, buff=0.3))
        self.play(FadeOut(stuff), FadeOut(ball), Transform(capb, capd), run_time=0.4)
        self.wait(1.2)
        end = Text("GOOD LUCK!", font_size=64, color=YELLOW, weight="BOLD")
        self.play(FadeOut(capb), FadeIn(end, scale=1.3), run_time=0.5)
        self.wait(0.8)
