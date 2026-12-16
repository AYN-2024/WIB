# Which Is Bigger?

[Play WIB](https://ayn-2024.github.io/WIB/) · [Android test build 0.9.1](https://github.com/AYN-2024/WIB/raw/refs/heads/main/qa/WIB-Samsung-0.9.1.apk)

Pick the bigger measurement in seven seconds. Watch the smaller object become the ruler.

## Web game · Shuffle

- [Play Shuffle](https://ayn-2024.github.io/WIB/) with 454 objects and 227 levels. Each pass uses every object once, counting misses and retries. Then the game remixes the pairs. Some measurements are still under review.
- Each three-second reveal updates the objects, ruler and numbers together on every animation frame. Tap during a reveal for a 200 ms crossfade. Tap the finished result to continue. Tap the question mark to see the measurements.
- If a device repeatedly misses frames, the game can reduce the drawing resolution between rounds. It raises it again after smooth rounds. The system's reduced motion preference suppresses decorative effects like confetti. [Check frame timing](https://ayn-2024.github.io/WIB/?stats=1) on the result screen after a full reveal.
- A wrong choice briefly shows a small red cross above your pick. The comparison plays and stays on screen until you tap. The clock snail appears when time runs out. Try again keeps the level and deals a fresh pair. Free bonus rounds advance even if missed.
- Pause hides the objects and labels. Resume restores the round and remaining time.
- Choose a pair lets you try any two different sizes without using a turn. Dots represent tiny copies, with one enlarged example alongside.
- [Classic](https://ayn-2024.github.io/WIB/?classic=1) keeps its original 100 levels and saved progress. Its second level compares a football with an Olympic pool.

- The opening percentage tracks the assets needed for the menu and current question. Audio data counts as it arrives. Fonts and artwork count when ready to draw. Later questions load in the background.
- Music starts once loading finishes when the device permits it. If the browser asks for interaction, tap the yellow speaker or Play. A saved mute preference is respected.
- The Android test build remains on Classic. It waits for audio focus and pauses on interruption.

## Android testing

The APK is a test build for Android 8 or later. It uses the separate application ID com.aynbeirut.wib.qa and version code 2. Its SHA-256 is 2a7c9386bb4302349b0066288b56eca8668722ffe199c1e786bd1db1d47f2988.

Open the android directory in Android Studio with SDK 36 for development. Gradle packages the shared docs directory. Keep all private signing material outside the repository.

## Running locally

Serve docs over HTTP with `python -m http.server 8000 --directory docs` and open http://localhost:8000/. Opening the HTML directly from disk can prevent the browser from loading the audio data.

Run `node tests/reveal.mjs`, `node tests/interactions.mjs`, `node tests/sprites.mjs` and `node tests/shuffle.mjs` for the game, sound, timing, image cache and object checks. Run `node tests/startup.cjs` with Playwright and its Chromium build installed for controlled network, audio and retry tests.

AYN Beirut · [Font licences](docs/wib/licenses.txt)
