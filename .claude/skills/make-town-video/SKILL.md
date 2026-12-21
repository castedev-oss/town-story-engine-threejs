---
name: make-town-video
description: Make a finished vertical "In this town..." Roblox-style story Short from an idea or a script, start to finish (script, characters, staging, voice, checks, render). Use when the user says "make a video", gives an "in this town / in this world" idea, pastes a script, or says "render it". Talks to the user like a beginner and does all the commands for them.
---

# Make a town story video

The user talks; you do the work. Keep them posted in short, friendly lines ("Writing the script...", "Now drawing
the video, this part takes a while"). Never show them JSON or code unless they ask.

## 0. Ready?

If `settings.json` is missing or a command says something isn't installed, use the `setup` skill first.

## 1. The story

- **First, ask how long** (only when YOU are writing the script; skip it if they pasted their own): "How long should
  the video be? Short (about 30 seconds), medium (about 1 minute) or long (about 2 minutes, the length of the most
  viral ones)?" Wait for the answer. Words: about 105 / 210 / 400 (the voice runs about 3.5 words a second). Details
  and how to fill 2 minutes: `town-story-scripts`.
- **They pasted a script:** use it word for word. Only change it if they ask. If a line names something the engine
  can't show (see step 3), tell them which line and suggest a small rewording.
- **They gave an idea:** write the script with the `town-story-scripts` skill. First do its step 1b (3 hooks and 3 twists, scored, pick the best in one line) and use `BRAINROT.md` for the jokes. Show them the script (just the text,
  plus the title) and ask "Want me to make this, or change anything?" Wait for a yes.
- **They have nothing:** use `town-story-scripts` to pitch 3 ideas and let them pick.
- **Shape:** every script follows the 6 steps in `town-story-scripts` (rule first, 3 to 5 world examples with silly
  names and exact numbers, "but me" with a named narrator, three tries, a twist that flips the rule, an ending that is a
  callback, a spooky reveal or a part-2 cliffhanger). Mood is funny or spooky.
- **Length:** what they chose (30 s, 60 s or 120 s). Plan the places by length: short 4 to 5, medium 6 to 8, long
  8 to 12 (a new place for about every line or two, so give each step its own set). A long story has 40 to 50 beats;
  that works fine, but the final render takes longer (more time on screen): say so. For a first video, short or
  medium is quicker.
  For a big first shot of the town, use set `town_overview` (or `town_overview_night`) with the shot
  `{"shot": "aerial", "at": "w0"}`: a high, slow camera over the whole town.
- Pick a short folder name: lowercase, underscores (`nose_grows`).

## 2. Start it

```
python make_video.py new <name> --text "<the whole script>"
python make_video.py cast
```

That makes `bounce/clips/<name>/` with `script.txt` and a starter `plan.json` (one beat per sentence).
Look at `assets/cast_lineup.jpg` to choose who plays whom. Ask the user only if they care ("Want to pick the
characters, or should I?"). Need someone who doesn't exist (a coach, a robot kid)? Use the `new-character` skill.

## 3. Stage it: write plan.json

Before the first video in a session, read:
1. `bounce/STORY_PIPELINE.md` (all rules: hooks, sets, props, verbs, checks): the whole file.
2. The docstring at the top of `bounce/tools/plan_story.py` (the plan.json format and every verb).
3. `examples/demo/plan.json` (a small working example).

Then fill in every beat:
- `"cast"`: role -> character name (`{"leo": "red", "mia": "mia"}`).
- Each beat: `"set"` (the place the line names; only sets that can be drawn: `school_front`, `school_hall`,
  their `_night` versions, and any set in `bounce/render/setlib/` that has a `.js` file), `"place"` (where everyone
  stands: `[x, y, yaw]`, yaw 0 faces the camera), `"do"` (actions on words: `"at": "w3"` = the 4th word of that
  beat).
- **Key words in the captions:** numbers and money ("$3", "500") turn yellow by themselves. To highlight more, add
  `"key": ["cow", "bank"]` to a beat (the words to colour, lower case): use it for the one or two words that carry the
  joke or the twist. No more than two per beat.
- **Beat 1 is the hook:** the rule happening with big motion from the first frame (run, fall, crash, crowd...).
- Every object, place and action a line names must be on screen (props, `hold`, verbs). See STORY_PIPELINE.
- **Keep it lively:** every beat gives the main character at least one body action (nod, point, jump, hop, shock...),
  not only a face change. Change the pose and the camera between beats. Key moments (the lie, the reveal, the
  punchline) get a `close` or `medium` shot of the subject. `check` reports LIVELY when someone just stands there.
- Shots are automatic. Add `"shots"` only to fix a problem. Sizes are `wide`, `medium`, `close`, `xclose`.
- Busy places get extras automatically; `"life": [walkers, groups]` changes it (`[0, 0]` = nobody).
- A stadium, square or hall full of people: `"crowd": {"n": 120, "area": [x0, y0, x1, y1], "do": "cheer"}` (also
  `stand`, `walk`, `sit`). Use it for "the whole town", "everyone", "thousands". Details: STORY_PIPELINE.
- Spooky story: `"look": "spooky"` (or a set named `school_front_spooky`), `"footprints"` for glowing prints that
  follow a walker, `"eyes"` for red eyes on a dark shadow person. Details: STORY_PIPELINE.
- Something that grows (a neck, a nose, arms, legs, a head): `"grow": [{"who": "leo", "part": "neck", "to": 3, "at": "w4"}]`. Details: STORY_PIPELINE.
- A number that counts up on screen (money, lies, days): `"counter"`. A missing-person style paper on a wall: `"poster"`. Details: STORY_PIPELINE.
- If no set fits a place in the script, build it: write a new JavaScript set file `bounce/render/setlib/<name>.js`
  plus its `<name>.json` (STORY_PIPELINE 0d, "Making and keeping new sets"), or pick the closest drawable set.
  Tell the user which. `check` names any set that can't be drawn yet.

## 4. Voice

```
python make_video.py voice <name> --target <seconds>
```

To use a ready-made fast narrator, add `--narrator` with classic, classic_slow, mia, emma, kid or grandpa: pick the one that
fits who tells the story (they keep their own pace, so `--target` is ignored).
Without it, the narrator in settings.json is used (`classic` by default; falls back to the free Microsoft voice).
`--target` is the length they chose in seconds (30, 60 or 120). If the user recorded their own voice, put it at
`bounce/clips/<name>/audio/vo_raw.mp3` first; it always wins. `--redo` makes a fresh voice after a script change.

## 5. Check and fix (repeat until 0 problems)

```
python make_video.py check <name>
```

Fix **every** problem it lists in plan.json, then run it again. What the tags mean and how to fix each is in
STORY_PIPELINE section 5 (PICTURE, BACK, BLOCK, INSIDE, EDGE, TINY, CLIP, HOOK, LIVELY). Typical fixes: turn people to face
the camera, move them apart, give a shot a different `az` or size, fewer extras (`life`).

## 6. Preview and look

Tell the user: "Making a quick preview so I can check how it looks (a minute or two)."

```
python make_video.py preview <name>
```

Then **look at the contact sheets yourself**: `bounce/clips/<name>/sheet_01.jpg`, `sheet_02.jpg`, ... (one row = a
few seconds). Check: the right place for each line, faces visible, nobody tiny or cut off, no camera inside a wall,
the hook moves. Fix what's wrong in plan.json, then check + preview again. One or two rounds is normal.

You can offer the preview to the user too: `bounce/clips/<name>/out.mp4` (small, quick quality).

## 7. Final

Tell the user: "Now drawing the full-quality video. This is the slow part: roughly 5-30 minutes depending on the
length and your computer. I'll tell you when it's done."

```
python make_video.py final <name>
```

Run it in the background if you can. If the computer struggles, set `"render_jobs": 1` in settings.json.

## 8. Done!

- Tell them the file: `bounce/clips/<name>/out.mp4` (1080x1920, ready for YouTube Shorts / TikTok). Open the
  folder for them if you can.
- Say what you checked (the pictures) and what you could not (you can't hear it): ask them to listen to the voice.
- **Music (optional):** without a music file, a soft background bed is made automatically. For real music: free
  instrumental tracks from the YouTube Audio Library (studio.youtube.com -> Audio library) or pixabay.com/music.
  Save it as `bounce/clips/<name>/audio/music.mp3` (no singing!), then run `python make_video.py post <name>` (a
  few seconds; it only redoes the sound and captions).
- Want changes? Small sound/caption changes: `post`. Picture changes: edit plan.json, `check`, then `final` again.
