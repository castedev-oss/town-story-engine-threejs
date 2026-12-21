---
name: town-story-scripts
description: Write scripts and pitch ideas for vertical "In this town..." / "In this world..." Roblox-style story Shorts that hold viewers to the end. Covers ideas, the hook, the beat map, word budgets, writing rules, a scorecard, titles, and making sure every line can actually be animated. Use when the user asks for a script, video ideas, a hook, a title, "what should my next video be", or gives a premise to turn into a script.
---

# Town story scripts

You write the script. The `make-town-video` skill turns it into a video. Explain things simply: many users are
beginners. Show them the script as plain text and ask before building.

## 1. Before writing

1. If there's no premise, pitch ideas (section 6) and let the user pick. Ask at most one question.
2. **Length (ask first, unless they gave their own script).** Before writing anything, ask: "How long should the
   video be?" with three simple choices:
   - **Short:** about 30 seconds (about 105 words).
   - **Medium:** about 1 minute (about 210 words).
   - **Long:** about 2 minutes (about 400 words). This is the length of the most viral ones.

   Wait for the answer. If they pasted a finished script, skip this question: use it word for word. Real voices here
   run about 3.5 words per second (measured: 430 words came out at 117 s), so use the word counts above; 330 words
   would only fill about 90 s. For a first video, short or medium renders faster.
3. Mood: **funny and warm** (money, pets, silly officials) or **spooky** (missing posters, glowing footprints, red eyes,
   a monster). Both win. Ask which, or pick one and say so.
4. Cast: use the bundled characters (`python make_video.py cast`, picture `assets/cast_lineup.jpg`). Use short,
   original names (Leo, Mia, Jax...).
5. If `my-notes/what-works.md` exists, read it first: the user's own results beat anything in this file.

## 1b. Self-scoring (before building anything)

Style rules: `BRAINROT.md`. Rule ideas: `IDEAS.md` (steal the shape, not the words). Before the user sees a script or
anything gets built, do this quickly (a few lines of output, not an essay):

1. Write **3 different hooks** (first lines) and **3 different twists**.
2. Score each 1 to 10 on **funny**, **surprising**, and **clear in one second**.
3. Pick the best hook and the best twist, and say in one line why. Then write the script around them.

Example output: `Hook B 9/8/9 (the neck needs a crane), Twist 2 9/9/7 (the lie that shrinks it). Why: it is the only twist that follows the rule's own logic.`

## 2. The shape (6 steps, from the most watched videos)

Almost every winner follows this. Build the script in this order.

1. **Rule in the first line.** "In this town, <strange rule>." One sentence, 12 words or fewer, with the
   consequence. It must be picturable in one second.
2. **Three to five world examples**, each a joke with silly names and **exact numbers**. Not "the mayor is rich" but
   "the mayor is called Okay and owns a golden hot tub"; not "a cow ate a lot" but "the cow has eaten 2 million
   straws, owns the bank and has a driver". One sentence or two each, one picture each.
3. **"But me."** The narrator says "I", has a **name** and often an age ("My name is Eli, I'm 12"), and is the one
   person the rule hurts or skips ("nobody says my name; in 12 years I made $3").
4. **Three tries.** "Plan one... Plan two... Plan three..." Each fails in a new, funnier way, in a new place. The
   third is the biggest.
5. **A twist that flips the rule.** The thing that made me lose is what wins (the kid who never said no finally says
   it at the perfect moment; "I never had a guardian angel, I am one"). Plant it early so it feels fair.
6. **Ending: pick one.** A callback to the first scene (same words, new meaning); a spooky reveal ("it was my mom");
   or a part-2 cliffhanger ("follow for part 2", "tell us in the comments"). Never a moral.

**Tip:** a repeated sound word ("huss huss huss" while bouncing a ball) shows up in many hits. One per video is
plenty; it makes the narrator memorable and gives the captions a beat.

**Spooky videos** keep the same six steps but the examples are creepy and the tries get scarier: missing posters,
glowing footprints, a figure with red eyes in the dark, fog. The twist is a reveal. Spooky ones are among the most
watched (11 to 12 million plays).

### The numbers

| thing | target |
|---|---|
| length | the user's choice: 30 s (105 words), 60 s (210 words) or 120 s (400 words) |
| first sentence | 12 words or fewer, contains the rule AND its consequence |
| places | **6 to 10 different places** in one story; a new place about every line or two |
| shots | a new picture about every second; no shot over 3 s |
| narrator | first person, **named** ("I" and a name by the 3rd or 4th line) |
| ending | stop on the last word |

| video | words | places | beats |
|---|---|---|---|
| short, 30 s | 100 to 110 | 4 to 5 | 14 to 18 |
| medium, 60 s | 200 to 220 | 6 to 8 | 24 to 30 |
| long, 120 s | 380 to 420 | 8 to 12 | 40 to 50 |

**Filling 2 minutes (long):** keep the 6 steps, but give each one more room.
- Step 2: 5 world examples (not 3), each in its own place.
- Step 3: "but me" gets a short scene of its own (one sight gag, plant the thing that wins later).
- Step 4: three full tries. Each has its own place, a setup line, the attempt and the fail (about 15 s each).
- Step 5: a longer twist with a rising counter or clock, then fast action shots.
- Step 6: a longer ending that calls back the first scene (or the reveal / part-2 cliffhanger).
- Aim for 40 to 50 beats and 8 to 12 different places. Keep every shot under 3 s.

Count the words; don't estimate. Stay within 5%. Short sentences (4 to 12 words) keep it fast; the voice is sped up
to the target with `make_video.py voice --target`.

**Also in most hits:** a loved one in danger or a villain with a face (troll, giant, the mayor), rising stakes
(a counter or clock), a reveal at about 75 to 80%, and an action finish. Use them when they fit; the 6 steps come first.

## 3. The rule (the premise)

Every script starts with **"In this town,"** or **"In this world,"** plus one rule and its consequence.

**The rule's effect must be visible and animatable.** Check it against what the engine can show
(`bounce/STORY_PIPELINE.md`; the main kinds):
- falls, launches, drops from the sky, sinking into the floor, popping out of the floor, flying
- a body growing wider (belly), poofing into a creature and back (turkey, pigeon, bugs, beetles, fireflies), bug
  spots/antennae/wings on a person
- crowds that follow a leader, appear, copy an action or leave one by one
- giant creatures (the Gatekeeper), on-screen counters (`counter`), posters (`poster`), signs, sparkles and flashes when the rule fires
- a body part growing: a long neck, nose, arms, legs, a big head (`grow`)
- 20+ faces (shock, joy, cry, scream, love, dizzy...), poses, pointing, waving, hugs, high fives
- props held or placed (phone, controller, pizza, bike, cookie jar, lamp...), sitting, eating, riding, sleeping
- places: school front/hallway/cafeteria, house driveway, bedroom, dining room, park, playground, doctor's office,
  map room, North Pole, a stadium with a crowd in the stands, a market street, the whole town seen from above (day
  or night, a good first shot: "In this town..."), a maze, and a plain Roblox baseplate, by day or night. Any other place gets built first as
  a new set: Claude writes it in JavaScript (bounce/STORY_PIPELINE.md 0d), then it can be used in every video

If the idea needs something not on this list, say so with the script: it can either be built first (Claude can add
sets, props and verbs to the engine) or the line can be changed.

A good rule passes six tests:
- **Concrete:** a known thing becomes real (a game, an object, a job, a saying). Picturable in one second.
- **Deadly or forever** (cartoon style): eaten, turned to stone, gone forever. Social-only stakes are weaker.
- **Visible** on a body, creature or sign.
- **Status at stake:** it sorts people into winners and losers.
- **Unfair to me:** the narrator starts on the losing side.
- **Has a twist**: the thing that makes the narrator lose early is what wins at the end.

**Kid-safe:** cartoon peril only. No gore, no blood, no realistic weapons on people, no real tragedies.

## 4. Beat map (times for ~100 s; scale to the length)

| time | step | what happens |
|---|---|---|
| 0-3 s | 1 rule | "In this town, [rule + consequence]." The first picture shows the rule happening, with big motion. |
| 3-25 s | 2 examples | 3 to 5 world examples, silly names, exact numbers, a new place each. Done by about 25 s. |
| 25-35 s | 3 but me | "My name is ___. I'm the [losing end]." One sight gag. Plant the thing that will win later. |
| 35-70 s | 4 three tries | Plan one, plan two, plan three. Each in a new place, each fails differently, getting bigger. |
| 70-85 s | 5 twist | "That's when I realized..." The rule flips. Fast action shots. |
| 85-100 s | 6 ending | Callback, spooky reveal or part-2 cliffhanger. Hard stop on the last word. |

For 60 s: 3 examples, two tries instead of three. Keep the rule, the named "me", the twist and the ending.

Pictures drive the script: **every step is a place change**. Give each beat a place the engine can draw (section 3
lists the built ones; anything else is built first as a set).

**Writing rules**
- One sentence = one or two pictures. If blocky characters can't act it out, cut it.
- Sentences of 4-12 words. Exact numbers ("212 crushes", "$3", "2 million straws"). Numbers show up in yellow
  in the captions.
- Never more than two "list" sentences in a row before something happens.
- Four named characters at most.
- End on the last word. No moral. A "follow for part 2" cliffhanger is fine when the story really stops mid-action.
- Original characters and stories only. Never copy another creator's script, names or channel.

## 5. Why it works

Shorts get pushed when people stay instead of swiping and watch to the end (or again). First 2.5 s: the rule and
its consequence on screen, understandable with the sound off. By 40 s: it's personal (me losing, someone I love at
risk). Middle: a new picture every second, a twist every 8-10 s. End: the twist wins and the last line calls
back the start, so a replay feels seamless.

### Worked example (original; shows the 6 steps, about 165 words, 60 to 70 s)

> In this town, whoever tells a lie grows a taller neck. (1 rule)
> The mayor, Mr. Okay, told 31 lies at breakfast. His neck is now taller than the town hall.
> The baker, Dot, said her donuts are healthy. She needs a ladder to look at her own oven.
> Our teacher claimed he never naps. He is asleep on the roof of the school, neck first. (2 examples)
> My name is Eli, I'm 12, and I have never lied once. Nobody believes that, so I get no cookies. (3 but me)
> Plan one: I tell the truth to the mayor. He says, "Nice try," and tickles me with his giant neck.
> Plan two: I ask Dot for a free donut. She says, "That is the first honest thing anyone said today." She charges me $9.
> Plan three: I climb the clock tower to shout the truth to the whole town. The wind blows. Nobody hears. (4 three tries)
> Then I see it. The only quiet kid in town is the one who can stop this: me. I take a deep breath and say the
> biggest lie ever told: "I love lying!" (5 twist: the honest kid lies on purpose)
> Every neck in town shrinks. The mayor lands in his hot tub with a splash. (6 ending)
> And that is why, in this town, I am the only one with a normal neck.

Places used: street, town hall, bakery, school roof, bedroom, clock tower, hot tub (7). Exact numbers: 31 lies, $9.
Callback: the ending returns to "normal neck" from the rule. (Write your own; never reuse this one.)

## 6. Ideas

1. **Brainstorm 30, throw away the first 15.** The first ones are what everyone else thought of (floor is lava,
   freeze tag, "every lie makes you shorter"...).
2. **Start from a specific kid moment**, not a famous game: being picked last, the substitute teacher, the group
   project, the last slice of pizza, mom's "we'll see", the fire drill during a test, the sleepover where you fall
   asleep first. Ask the user for one from their own life: those are the best.
3. **Collide two unrelated things** (a literal bee at a spelling bee).
4. **Make it real** with a deadly-or-forever rule, a twist, a villain with a face and a loved one.
5. **Give the narrator a specific weakness** (the slowest kid, a 3-letter name).

Before pitching, search YouTube for the idea (a few phrasings) if you can, and drop anything already made.
Pitch the top 3 with the 60-second test: (a) first sentence, (b) first picture, (c) who is in danger by 40 s,
(d) the twist, (e) the ending. Let the user pick.

**Scorecard** (0/1/2 each, 22 max; write at 15+):

| # | question | 0 | 1 | 2 |
|---|---|---|---|---|
| 1 | Concrete? | needs a paragraph | a stretch | one picture |
| 2 | Deadly or forever in sentence 1-2? | social only | implied | stated |
| 3 | Rule visible in the first frame? | a kid standing | after 2 s | frame 1 |
| 4 | Twist planted by 30 s, used at the end? | none | a catch | yes |
| 5 | Villain with a face? | none | a force | a character |
| 6 | Loved one at risk by 40 s? | no | emotional | physical |
| 7 | I'm on the losing end, in the way that wins? | no | mildly | exactly |
| 8 | Reveal at ~75-80%? | none | small | reframes it |
| 9 | Action climax? | talk | some | action + one line |
| 10 | Ending? | moral | an image | callback to the start |
| 11 | Can the engine show it today? | no | one new thing | yes |

## 7. Titles

2-4 words, at most one word in CAPS: "Don't Splash", "Never Say DAD", "The Riddle Game". Or the rule itself:
"In This Town You Are A Chess Piece". Offer three.

## 8. Output

Save to `scripts/<slug>.md`:

```
# <Title>
length: 60 s | words: 258
rule: <one sentence with its consequence>
twist: <what the narrator planted> -> <how it wins>
cast: I (<name> = <character>), <friend>, <loved one>, <villain>
score: <n>/22

## Script
<the full narration, one paragraph>

## Pictures
| sentence | objects | places | actions | engine has it? |
```

Then give the user just the title and the script text, and ask if they want it made.

## 9. Check before showing

- [ ] Starts with "In this town," or "In this world,".
- [ ] First sentence 12 words or fewer, with the consequence.
- [ ] Every sentence's objects, places and actions are in the Pictures table, and the engine can show them (or
      they're flagged "to build").
- [ ] The 6 steps are all there, in order. The narrator has a name. Three tries (two for 60 s).
- [ ] 6 to 10 places. 3 to 5 world examples with silly names and exact numbers.
- [ ] Word count within 5% of the budget for the length the user picked.
- [ ] Twist planted early and paid off. Ending is a callback, a spooky reveal or a part-2 cliffhanger, not a moral.
- [ ] Kid-safe, original names, no real brands or creator names.
