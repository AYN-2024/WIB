# Which Is Bigger?

[Play WIB](https://ayn-2024.github.io/WIB/) · [Android test build 0.9.1](https://github.com/AYN-2024/WIB/raw/refs/heads/main/qa/WIB-Samsung-0.9.1.apk)

Pick the bigger measurement in seven seconds. Watch the smaller object become the ruler. Try level two to see how many footballs span an Olympic pool.

## Transit r6

- 100 levels with the original order, automatic scale reveal, tough wins and manual Next.
- The opening percentage tracks the assets needed for the menu and current question. Audio data counts as it arrives. Fonts and artwork count when ready to draw. Later questions load in the background.
- Music starts once loading finishes when the device permits it. If the browser asks for interaction, tap the yellow speaker or Play. A saved mute preference is respected.
- The Android build uses the same game files offline. It waits for audio focus and pauses on interruption.

## Android testing

The APK is a test build for Android 8 or later. It uses the separate application ID com.aynbeirut.wib.qa and version code 2. Its SHA-256 is 2a7c9386bb4302349b0066288b56eca8668722ffe199c1e786bd1db1d47f2988.

Open the android directory in Android Studio with SDK 36 for development. Gradle packages the shared docs directory. Keep all private signing material outside the repository.

## Running locally

Serve docs over HTTP with `python -m http.server 8000 --directory docs` and open http://localhost:8000/. Opening the HTML directly from disk can prevent the browser from loading the audio data.

Run `node tests/reveal.mjs` for the round and audio regression checks. Run `node tests/startup.cjs` with Playwright and its Chromium build installed for controlled network, audio and retry tests.

AYN Beirut · [Font licences](docs/wib/licenses.txt)
