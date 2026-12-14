# 001: The campus runs to the horizon, with a miniature look in Orbit view

**Date:** 2026-12-14

## Decision

The campus is a full-bleed world (it fills the screen to a hazy horizon) instead of a tabletop model with a visible edge, and Orbit view adds a tilt-shift blur (blurring the top and bottom of the frame so a full-size scene looks like a miniature) to keep the toy-diorama feel.

## Why this came up

The design described the campus as "shown as a tabletop model." Tarik then shared a mood reference: a lush, stylized campus that runs to the horizon, dense with round trees. The two pull in different directions, and the choice affects every view mode and the first ten seconds a judge spends on the site.

## Options

- **Tabletop.** The campus sits on a board; you can see its edge. Simplest to build, makes a tidy share image. Cost: in the two walking views (Walk with Tabs, First person) the edge of the world sits at eye level, and the whole thing reads smaller than the reference.
- **Full-bleed.** The campus is the world, ringed by dense trees that fade into haze. Immersive in every view, closest to the reference. Cost: more trees and a fog setting, and a speed risk on phones.
- **Full-bleed plus tilt-shift in Orbit.** As above, with a blur effect that makes the overhead view look like a model. Cost: one extra render effect to tune.

## What we chose and why

Full-bleed plus tilt-shift. Recommended by Claude, approved by Tarik. Two of the three view modes are on the ground, where a table edge breaks the illusion; judges form an impression in about ten seconds of Orbit view, and a world that runs to the horizon reads as more ambitious than a board. Tilt-shift keeps the miniature charm the design asked for. None of the extra work spends Meshy credits: the trees are a few rounded models drawn many times in code.

## What we gave up

Simplicity, and the built-in tidy framing of a tabletop. The share image for the transcript now needs its own framed overhead shot. Dense trees add phone speed risk, handled by drawing fewer trees on phones.

## How we'll know if this was right

- The paprika3d screenshot of Orbit view shows no visible world edge at default zoom and maximum zoom-out.
- In Walk with Tabs, walking to every edge of the yard never shows empty space past the trees.
- The scene stays within the design's speed budget on the phone profile with the tree ring in place.

## What actually happened

