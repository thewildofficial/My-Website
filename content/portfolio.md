---
title: "Projects"
description: "Experiments with language models, a shell for a Java class and a few things I wanted to use."
---

## When Words Override Consequences

say there are two buttons labelled “say red” and “say blue”. the person on the other end does the exact opposite of what you tell them. you want them to pick red. which button do you press?

“say blue”, obviously.

first i wanted to know whether a language model (Qwen) could even follow the rule. when asked what either move would do, it got that right about 99% of the time.

then i asked it to actually win.

in one experiment it got that right 79% of the time. give it four perfectly good examples of how to play and that drops to 55%.

call the very same buttons X and Y and it gets every single one right in that test. i'd quite like to know why.

[the experiment, results and a couple of things that didn't work](https://github.com/thewildofficial/when-words-override-consequences)

## Can a language model tell when it's about to be wrong?

i wanted to run a small model on my laptop and have it ask a bigger one for help when it got stuck. the slight inconvenience is that the small model has to realise it's stuck.

i thought we could tell by looking at what was happening inside the model as it read the question. that looked promising until we changed the kinds of questions we were asking. in some of the early tests, even the length of the question was giving the game away.

i put this one on hold in october 2026.

[experiments](https://github.com/thewildofficial/epistemic-steering) · [replication](https://github.com/thewildofficial/epistemic-probing-replication) · [earlier preprint](https://www.researchgate.net/publication/404629800_Epistemic_Steering_Using_Hidden-State_Probes_to_Route_LLM_Behavior_and_Prevent_Hallucinations)

## Dreamer

i have a [second brain](/about/#my-second-brain). at some point i realised i was getting very good at putting things into it.

suppose i read something today that contradicts a note i wrote six months ago. how would i even know to go looking for that note?

i worked on a prototype at Superfold Intelligence that goes through old notes and proposes edits. you get to see exactly what it wants to change and decide whether you agree.

## Software

- [Minerva, 2020](/minerva/). my figma mockup of a GPT-3 tutor when i was 15.
- [PeatLearn](https://github.com/thewildofficial/PeatLearn). my final project at IIT Ropar. i wanted to be able to ask a question of the entire body of Ray Peat's writing and find out where exactly he'd said what.
- [Hypnogen](https://github.com/thewildofficial/hypnogen). a mac app for generating hypnosis tapes. (i went down this rabbit hole where i was reading about ericksonian hypnosis and neuro-linguistic programming every day and genuinely believed i could hypnotise myself into being 6'5" with an IQ of 150.)
- [EchoX](https://github.com/thewildofficial/EchoX). i wanted voice notes on twitter. the trick is to send a video.
- [airport ground control](https://github.com/thewildofficial/gradient-ascent-atc). a simulation where a language model has to get a plane from the runway to the right gate and back out again.
- [MammothBox](https://github.com/thewildofficial/MammothBox). the hackathon brief was to store and retrieve files. we built a system that could watch your videos, listen to your audio and decide where everything went. we got rejected.
- [a shell](https://github.com/thewildofficial/rust-ridden-shell). in rust. for an operating systems class that wanted java.

[recent activity](/github-monitor/) · [more on github](https://github.com/thewildofficial?tab=repositories)
