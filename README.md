# SUMMONER — Module 01: GOD Character + Gold Arena

Standalone AAA 3D Action RPG module built from scratch with **Three.js**, **procedural PBR textures**, **custom GLSL shaders**, **BVH raycast camera**, **Capacitor Android**, and **Vite** — faithfully implementing *SUMMONER Module 01 Complete Visual & Technical Reference Bible v2.0*.

## Included Modules (Milestones 1–4)
- **Milestone 1:** `ACESFilmicToneMapping` + `RoomEnvironment` IBL + selective `UnrealBloomPass`, procedural canvas PBR textures (`PBRMaterialLibrary.js`), 5 animated GLSL shaders, `three-mesh-bvh` raycast third-person camera, decoupled Character & Arena Selection (`DEC-007`), clean mobile HUD with 9 custom gilded RPG icons (zero debug buttons).
- **Milestone 2:** Articulated **GOD Character** rig (`GodCharacterRig.js` + `loadCharacterModel` GLTF hook, flowing split cape physics), **Royal Divine Longsword** & **Arcane Dual Pistols** with instant holster/sheath swap, full 6-category Animation State Machine (4-hit combo, hit-stop, timed parry, Hexagonal Sapphire Ward, Skyward Divine Slash, Victory Salute), **4-Player Divine Covenant** squad with zero-GC curved golden-sapphire energy tether ribbons & bidirectional HP/XP/Loot pulse orbs.
- **Milestone 3:** Full 320m × 210m **Gold Arena** cardinal world geography (`Sacred Lands` West + 6-step GOD Temple Ritual + Ancient Ruins puzzle + Celestial Waterfalls cave + Guardian Grounds, `Golden Kingdom` Center + King Aldric/Queen Elara heal-only/Seraphina/Royal Council + all 7 LOCKED Economy & Mercenary rules, `Frostfang Mountains` North, `Grand Sea` South, `Ashen Frontier` border + Golden Gate barrier + Watchtower + 3 destructible ward-stones + Hidden Southern Flank, separated `Demon Territory` East).
- **Milestone 4:** All **16 Bestiary Enemies** with role-based AI, **6-Zone Walkable Demon Fortress** interior with hidden flank passages & traps, **3 Guardian Bosses** (*The Dread Marshal*, *The Soul Matriarch*, *The Abyssal Dragon*), **4-Phase Final Demon Lord**, **Final Divine Covenant Overdrive**, Victory Cinematic & Rewards, and Defeat/Retry screen.

## Quick Start (Web)
```bash
npm install
npm run dev
```

## Build Production Bundle & Android APK
```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```
The compiled debug APK outputs to `android/app/build/outputs/apk/debug/app-debug.apk`.
