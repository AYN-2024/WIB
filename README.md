# Which Is Bigger?

[Play WIB](https://ayn-2024.github.io/WIB/) · [Android test build 0.9.1](https://github.com/AYN-2024/WIB/raw/refs/heads/main/qa/WIB-Samsung-0.9.1.apk)

Pick the bigger measurement in seven seconds. Watch the smaller object become the ruler.

## Web game · Bigger or Not?

[Play the latest browser build](https://ayn-2024.github.io/WIB/) · [Original B01](https://ayn-2024.github.io/WIB/b01/) · [Discovery experiment](https://ayn-2024.github.io/WIB/discovery/)

The web trial uses the AYN Beirut portrait shell, 119 objects and 4,449 eligible comparisons. Follow each arrow to see which dimension counts. The trial keeps the 3/3/4 route and has its own save. Difficulty is provisional. The web release does not update Android.

Run `node tests/web-main.mjs` to check the published file against its release digest, the shell against Original B01 and the entry routes. Keep the release digest tied to the exact independently tested bytes.

## Archived web game · B23 Shuffle

- [Play Shuffle](https://ayn-2024.github.io/WIB/b23.html) with 624 levels and 1,248 objects. The game uses 1,247 draft measurements from Batches 1–23 and a one-metre reference stick. The sizes are still under review.
- Each full pass uses every object once, counting misses and retries. The game then chooses a different mix from 12 prepared decks. Left and right are randomized.
- The opening deck has 250 Obvious, 345 Normal, 25 Hard and 4 Extreme comparisons. Extreme rounds are free bonuses. Every fifth level is a checkpoint, followed by an easier comparison. The gaps generally get smaller as you progress.
- Your previous clears carry over. The first pass after upgrading skips objects already seen. If the remaining catalogue count is even, the extra reference stick waits for the next full pass.
- Each three-second reveal updates the objects, ruler and numbers together on every animation frame. Tap during a reveal for a 200 ms crossfade. Tap the finished result to continue. Tap the question mark to see the measurements.
- If a device repeatedly misses frames, the game can reduce the drawing resolution between rounds. It raises it again after smooth rounds. The system's reduced motion preference suppresses decorative effects like confetti. [Check frame timing](https://ayn-2024.github.io/WIB/?stats=1) on the result screen after a full reveal.
- A wrong choice briefly shows a small red cross above your pick. The comparison plays and stays on screen until you tap. The clock snail appears when time runs out. Try again keeps the level and deals a fresh pair. Free bonus rounds advance even if missed.
- Pause hides the objects and labels. Resume restores the round and remaining time.
- Choose a pair lets you try any two different sizes without using a turn. Dots represent tiny copies, with one enlarged example alongside.
- [Classic](https://ayn-2024.github.io/WIB/?classic=1) keeps its original 100 levels and saved progress. Its second level compares a football with an Olympic pool.

- The opening percentage tracks the assets needed for the menu and current question. Audio data counts as it arrives. Fonts and artwork count when ready to draw. Later questions load in the background.
- Music starts once loading finishes when the device permits it. If the browser asks for interaction, tap the yellow speaker or Play. A saved mute preference is respected.
- The Android test build remains on Classic. It waits for audio focus and pauses on interruption.

## Playtest notes

[Play Shuffle with notes](https://ayn-2024.github.io/WIB/?review=1) shares normal progress and draws. Use **Choose a pair** to try a comparison without spending a turn.

- Tap **+ Note** after a reveal or timeout. Rate how the pair felt, flag any problems or type a comment. Saving leaves you on the result. A retry gets its own note.
- Open **My notes** on the home or pause screen to edit saved comments, catch up on the last 12 results in this tab or **Export CSV**. Only saved notes are exported. They stay in this browser until site data is cleared. There is no automatic submission.
- The export includes the actual pair in display order, what was measured, the selected answer, active answer time and the previous Shuffle pair when available. The size tier comes from the deck. The difficulty rating comes from the player. Practice is marked separately.

## Archived Android testing

The APK is a test build for Android 8 or later. It uses the separate application ID com.aynbeirut.wib.qa and version code 2. Its SHA-256 is 2a7c9386bb4302349b0066288b56eca8668722ffe199c1e786bd1db1d47f2988.

Open the android directory in Android Studio with SDK 36 for development. Gradle packages the shared docs directory. Keep all private signing material outside the repository.

## Running locally

Serve docs over HTTP with `python -m http.server 8000 --directory docs` and open http://localhost:8000/. Opening the HTML directly from disk can prevent the browser from loading the audio data.

For B23, run `node tests/reveal.mjs`, `node tests/interactions.mjs`, `node tests/review.mjs`, `node tests/sprites.mjs`, `node tests/shuffle.mjs` and `node tests/migration.mjs` for the game, notes, sound, timing, image cache and object checks. Run `node tests/startup.cjs` with Playwright and its Chromium build installed for controlled network, audio and retry tests.

Run `python tools/ramp.py` to reproduce and compare the twelve decks. The Batch 23 build used NumPy 2.3.5 and SciPy 1.17.0. Matching runs offline so the game only has to select the next pair. If a future batch changes the decks, migrate the saved row indices and update the cache keys together.

AYN Beirut · [Font licences](docs/wib/licenses.txt)
