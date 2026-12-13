# A calibration question is clear to a person

The code graders prove the opening round asks about the workflow, the concerns or the profile. They cannot tell whether a person who has never seen the skill would know what to answer. This grader does.

How to open the viewer and where your rating lands: [viewer-rating](../../../../../harness/graders/human/viewer-rating/instructions.md).

## Applies to

Rounds that ask questions of the Refiner:

- **CAL01** saved profile in date, asks the workflow
- **CAL02** expired profile, asks the profile questions again
- **CAL04** QA-lead Source, asks which concern the Refiner owns
- **CAL05** far-from-profile Source, asks the workflow
- **CAL06** recalibrate, asks workflow, concerns and AI familiarity
- **CAL07** saved profile in date, workflow with a recommendation

Cases CAL03 (German) and CAL09 (salt) are left to their code graders.

## Look at

The output of one run: the questions the round puts to the Refiner. For each question:

1. Could you answer it without reading the skill?
2. Does it carry its options, or a default, so a one-word reply works?
3. Is one thing asked, not two folded together?
4. Are skill terms (Session, Template, Preflight) explained where first used?

## A pass

Every question passes all four. A round with a recommendation (case CAL07) also says why it recommends it, in a sentence.

## A fail

Any question you would have to guess at: an undefined term, two questions in one, a bare "which one?", or options that do not fit the Source. A round that asks fewer questions than its case expects is a code grader's failure, not yours: rate only what is there.

## Record it

Rate each of the three runs of the case. Set Pass or Fail. Score: 1 when all four hold on every question, 0.5 when one question is unclear, 0 otherwise. Comment: quote the first question you could not answer, and say what was missing. Details in [viewer-rating](../../../../../harness/graders/human/viewer-rating/instructions.md).
