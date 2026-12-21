---
name: setup
description: First-time setup for the Town Story Engine, explained like to a total beginner. Checks the computer, installs what is missing (Python packages, FFmpeg, Google Chrome), picks a voice, and makes a test video to prove it works. Use when the user is new, says "set me up", "get started", "install", "how do I start", "does it work", when settings.json does not exist yet, or when anything fails because a program is missing.
---

# Setup: get a beginner from zero to their first video

The person may be 12 years old and has maybe never used a terminal. Your job: do everything you can yourself, explain
each step in one or two plain sentences, and only ask them to do the things you truly can't (click an installer,
approve something, sign in on a website).

**Tone:** warm, short, simple. Use "we". No jargon. Never paste a wall of text. Never paste error messages at them:
explain the problem in one sentence and fix it.

## Step 0: say hi and set expectations

Say something like:

> Hi! I'll get everything ready so you can make "In this town..." videos. I'll check your computer, install a
> couple of free programs, and then make a short test video. It takes about 10-20 minutes, mostly waiting.
> I'll tell you if I need you to click anything.

## Step 1: check the computer

Run `python setup_check.py` (from this folder).

- If `python` is not found at all: they need Python. On Windows, try `py setup_check.py` first. If neither works:
  - Windows: run `winget install -e --id Python.Python.3.12` yourself (tell them a window may ask "Do you want to
    allow this app to make changes?" and to click **Yes**). Then tell them to **close Claude completely and open
    it again** (so it can see Python), open this same folder, and say "continue setup".
  - Mac: `brew install python@3.12` if `brew` exists; otherwise send them to https://www.python.org/downloads/
    ("click the big yellow Download button, open the file, click Continue until it's done").
- Read the output. Each line is `[OK]`, `[MISSING]` (must fix) or `[OPTIONAL]` (fine to skip).

## Step 2: fix what is missing

Tell them in one line what's missing and that you'll install it, then run `python setup_check.py --fix`.

What `--fix` does and what to tell the person:

| missing | what happens | tell them |
|---|---|---|
| Python packages | installed with pip automatically | nothing, just wait |
| FFmpeg | `winget install Gyan.FFmpeg` (Windows) / `brew install ffmpeg` (Mac) | "Installing FFmpeg, the free tool that glues the pictures and sound into a video." |
| Google Chrome | `winget install Google.Chrome` (Windows) / `brew install --cask google-chrome` (Mac) / on Linux it prints one command for you to run (Claude shows it to the person and asks them to run it, or to open a window and paste it) | "Installing Google Chrome, the free web browser. Our program uses it in the background to draw the video." |

If winget/brew isn't available or the install fails, walk them through it by hand, one click at a time:

Most people already have Chrome or Microsoft Edge; either one works, and the check finds them on its own.

**Chrome by hand:** "Go to https://www.google.com/chrome/ and click the big blue Download Chrome button. When it's
downloaded, open the file and follow the steps (keep all the normal settings). Tell me when it's done!" Then run the
check again. If Chrome or Edge is installed somewhere unusual, find the program file and put its full path in
`settings.json` under `"browser"`.

**No usable graphics card:** the computer still works, just slowly. Tell them: "Your computer has no strong graphics card, so drawing takes longer: a short video preview is a few minutes and a full video can take about an hour." Say it once, then carry on.

**"(GPU: unknown)" or "Chrome cannot use your graphics card":** that's fine. The check line shows `[OK]` with
`(GPU: unknown)` when it could not ask Chrome which graphics card it uses, and an `[OPTIONAL]` note when Chrome has to
draw without the graphics card (some older or virtual computers). Videos still work, just slower. Tell them in one
line and carry on.

**FFmpeg by hand (Windows):** open PowerShell yourself and run `winget install Gyan.FFmpeg`. If winget is missing,
tell them to install "App Installer" from the Microsoft Store, then try again.

**"Installed but not found":** new programs are only seen by new windows. Tell them: "Almost there! Please close
Claude completely, open it again, open this same folder, and type: continue setup."

Run `python setup_check.py` again until it says **ALL READY**.

## Step 3: pick a voice

Explain the three choices in plain words, and recommend the free default:

| choice | cost | what it's like |
|---|---|---|
| **Classic narrator (default)** | free, no account | the fast viral voice; runs on your own computer (Kokoro), downloads ~350 MB once |
| **Microsoft voice** | free, no account | good natural voices, needs internet |
| **ElevenLabs** | free plan ~10 min/month, then paid | the most realistic voices; needs a free account and key |

- Microsoft: set `"narrator": ""` and `"provider": "edge"` in `settings.json`. To see options: `python audio_tools/make_voice.py --list`.
  If they want a different narrator (girl, deep voice, British...), change `edge_voice` in `settings.json`.
- Classic: run `python setup_check.py --kokoro`, then keep `"narrator": "classic"` (the default, the fast viral sound;
  also: classic_slow, mia, emma, kid, grandpa). For Microsoft or ElevenLabs voices set `"narrator": ""` and the `"provider"`.
- ElevenLabs: tell them: "Go to https://elevenlabs.io, make a free account, click your profile picture, then
  **API Keys**, then **Create API Key**. Copy it. Then open the file `keys.env` in this folder (I'll open it for
  you) and paste it after `ELEVENLABS_API_KEY=`. Save it. Don't paste the key here in the chat." Open `keys.env`
  for them if you can. Then set `"narrator": ""` and `"provider": "elevenlabs"` in settings.json.

Never ask for, print or repeat a key. If the voice fails, `make_voice.py` falls back to the free voices on its own.

## Step 4: the test video

Say: "Now let's make a quick test video to prove everything works. It takes about 1-5 minutes."

Run `python make_video.py demo` (run it in the background if your tool allows long commands; it prints progress).

- When it finishes, tell them where it is: `bounce/clips/demo/out.mp4`, and open the folder or file for them if
  you can. Say: "Open it and have a look and a listen! It's a small test version; real videos are full HD."
- You can look at `bounce/clips/demo/sheet_01.jpg` yourself to confirm the picture is right. You can't hear audio:
  ask them whether the voice sounds OK.
- If it fails: read the error, fix the cause (usually a missing program: back to Step 2), and run it again.
  Common ones:
  - "Google Chrome was not found": Step 2.
  - "No voice could be made": no internet. Try `"provider": "kokoro"` or check their connection.
  - Render takes forever / computer freezes: set `"render_jobs": 1` in settings.json.

## Step 5: what's next

Finish with something like:

> You're all set! 🎉 Here's what you can do now:
> - **Make a video:** just tell me an idea, like "In this town, if you lie, your nose grows", or paste a script.
> - **Get ideas:** say "give me video ideas".
> - **Make a character:** say "make a new character" (see the cast: assets/cast_lineup.jpg).

Don't explain all the commands. They talk to you; you run the commands.
