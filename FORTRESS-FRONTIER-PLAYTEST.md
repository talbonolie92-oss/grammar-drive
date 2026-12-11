# Fortress Frontier — Playtest Guide

This is a local, single-device tower-defense prototype. It does not connect to Firebase or support multiplayer.

## Open the game
Open `fortress.html` from a static web host. The page loads its styles and JavaScript modules from the same repository, so do not open the HTML through a file preview that blocks ES modules.

## First run
1. Choose Casual, Standard, or Veteran difficulty before starting.
2. Select a tower, then tap one of the empty marked build sites.
3. Build a mix of Archer, Arcane, and Cannon towers.
4. Start the first wave and watch the route toward the Heartstone.
5. Tap a built tower to inspect it, upgrade or sell it, or cycle its target priority.
6. Use the Conditional Sentences test for the 20-question assessment and in-game rewards.
7. Bosses appear every fifth wave and telegraph their charge before surging.

## Controls and systems
- Start next wave / Restart battle: begins the next wave or resets after defeat.
- Pause: freezes the battle; the assessment also pauses an active battle.
- Arcane Surge: temporarily increases tower damage.
- Target priority: First, Strongest, or Closest.
- Difficulty locks after the first wave begins. Changing it during preparation resets the setup.

## What to report during testing
Please note the device and browser, selected difficulty, wave number, and exact action before any issue. Useful checks include:
- Can you place and select towers reliably with touch?
- Are labels and enemy health bars readable at your screen size?
- Do projectiles, splash damage, upgrades, and selling behave correctly?
- Does the game remain responsive during later waves and boss charges?
- Does the assessment pause/resume correctly and award its reward only once per battle?

## Current limitations
- Single-device prototype; no accounts, cloud saves, or multiplayer.
- Browser/mobile playtesting is still required. Automated checks cover module syntax and deterministic gameplay helpers, not the full visual experience.
