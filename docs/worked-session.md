# One play from two cameras

[Product](spec.md) · [Time mapping](media.md) · [Coaching](coaching.md) · [Service](contracts.md)

**Illustrative acceptance fixture.** Names, events and times here are invented. This example defines an expected result for an implementation. No footage is included.

## The run you can only see from the goal

A midfielder receives a square pass, facing the touchline. The near defender is closing. The first camera ends at the edge of the center circle. Behind the goal, a second camera shows a teammate starting a run into the far channel. The player lays the ball back. The coach wonders whether an earlier scan might have opened another option.

The question is “What would you do on your next touch?” The player can set it back, turn, switch, carry, explain another action or say they cannot tell. No answer is predetermined. A safe return pass can be defensible even when a teammate is visible.

## Before anyone answers

- Ada organizes a permitted adult 5v5 session. Tobi contributes B using a private invitation. Ada can edit A and B for the squad. Tobi cannot view the squad. Nia gets the lesson with no raw footage grant. The initial training permission excludes public sharing.
- Period two has its own zero, direction and two camera labels. An observer marks the pass about one second late. Ada uses frame steps to place the freeze just before contact. She confirms a different visible action close to it and publishes version 1. For the positive case B is continuous.
- The two original timestamps are offset, with B drifting by 200 parts per million. Map time as in the [worked calculation](media.md#checking-an-alignment). These are desired source times. The player must resolve actual frame timestamps and disclose any approximation.

| Point | Period seconds | A seconds | B seconds | Visible to Nia before commit |
| --- | ---: | ---: | ---: | --- |
| Approach starts | 294.000 | 296.000 | 299.2588 | A only |
| Independent event | 298.000 | 300.000 | 303.2596 | A only |
| Decision held | 300.000 | 302.000 | 305.2600 | A only, including the safe still |
| Outcome ends | 304.000 | 306.000 | 309.2608 | Neither outcome |

Assume an editor identifies the independent event in B at 303.3000. The difference is 40.4 ms on B’s clock and approximately 40.39 ms on the period clock. The interval can pass if all other checks pass. At B time 303.3500 the error is about 90.38 ms on the period clock. Require a correction or refuse the comparison. Compare without rounding to displayed decimals.

## The answer and the correction

1. Nia opens on her phone. The received clip has no later frames. She marks the space behind the midfielder and chooses “turn”. She writes “I expect pressure on my right” and submits. The connection drops after the server accepts.
2. Opening on the web returns the original answer and the current phase. A retry from the phone receives the same accepted receipt. No extra attempt or reminder appears.
3. Nia chooses “Show the other side”. Both views initially stay paused. She inspects B, plays the action and reads a coach annotation. The saved original still says “turn”. A separate reflection now says “I would set it back if the near defender is this close.”
4. In her tablet browser, Ada draws a dashed route on B. Nia responds privately that the passing lane was screened. They agree to practice checking the far side before receiving. Neither person's note overwrites the other.
5. Before Thursday, the agent finds a different authorized play with similar pressure. It explains why that situation was chosen. Nia saves a rehearsal for the bus, completes it offline, then practices with a teammate and records one opportunity at the next session. Count one first answer, one rehearsal and one field observation separately.

## Break the fixture

| Change one thing | Expected outcome |
| --- | --- |
| B has a recording gap over [305, 307) | B cannot be verified at the freeze. Ada can issue a single-angle lesson that reveals the continuation from A. No fabricated run. |
| Tobi withdraws B after commitment | Revoke the paired outcome and B-dependent comments. Keep only permitted personal text. Explain the withdrawal and offer an independently approved A-only version. |
| Nia has already watched B | Use rehearsal mode even if she has never answered this particular edit. |
| An editor moves the freeze two frames | Create a new version, new verification and a new permitted approach asset. Earlier history does not become an answer to the new question. |
| A coach sees six assignees, four answers and one withdrawal | Show four submissions, one pending, one withdrawn. For completion among eligible players show 4/5. For accuracy on this open question show no score. |
| Somebody asks to publish the exchange | Deny public output. A squad training grant does not cover a public demo. |

## Solo use on the same evening

If Ada never joins, Nia can import her own authorized single clip. She scrubs backward to before her touch, labels the situation, picks a response and reveals the rest. She can record a better option, sketch the lane, set a field exercise and bring a fresh example next week. This is a self-authored rehearsal. Its value is retrieving the player's own lesson when they return to the pitch.
