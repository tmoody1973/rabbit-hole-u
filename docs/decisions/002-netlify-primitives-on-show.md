# 002: Make AI Gateway and Netlify Database visible to the judges

**Date:** 2026-12-14

## Decision

Add five requirements (N1–N5 in the design, plus an extended Q4) whose job is to show the two featured Netlify primitives at work: receipts on every AI answer, a cost colophon on the transcript, the year stored as a visible migration history, a live request line backed by the database, and an honest account of how voice uses them. Share images per transcript are drawn by an Edge Function.

## Why this came up

The hackathon judges "use of the featured primitives" (AI Gateway and Netlify Database). The design already used both well, but almost entirely out of sight: a judge saw nice pages, not the gateway or database behind them. Voice was a soft spot: the gateway serves no realtime or speech models (checked against its live model list on 2026-12-14), so voice runs on Tarik's own OpenAI key.

## Options

- **Leave it as designed.** No extra work. Cost: judges may underrate primitive use they can't see, and voice looks like it sidesteps the gateway.
- **Make existing work visible** (chosen). Receipts, colophon, migration count, request line, stated voice split. Cost: about four hours of build time, plus about two for the share-image Edge Function.
- **Add primitive "stunts"**, such as turning deploy-preview database copies into a feature. Cost: hours spent on things judges never see.

## What we chose and why

Make existing work visible, all five items. Proposed by Claude, approved by Tarik. Most of it displays data the app produces anyway (token counts come back with every model call; migrations are the required way to change production data), so it adds judge-visible value without many new moving parts. The voice split is stated rather than hidden: the voice model itself runs on OpenAI's key, and every lookup it triggers goes through the gateway and database with its own receipt.

## What we gave up

About six hours of a one-day build. Receipts expose real costs on screen, which invites scrutiny if a number looks off. The request line stores visitors' questions, which means storing user text: it follows the same seven-day expiry as visitor data.

## How we'll know if this was right

- Every answer in a ten-question test shows a receipt whose numbers match the provider's usage fields.
- The colophon total equals the sum of that campus's receipts.
- Judge feedback or scoring mentions the gateway or database by name.

## What actually happened

