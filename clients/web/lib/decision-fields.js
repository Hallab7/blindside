export function decisionErrors(input) {
  const errors = {};
  if (!input.question.trim()) errors.question = 'Enter the question the player will answer.';
  if (!input.outcome.trim()) errors.outcome = 'Describe what happened after the decision point.';
  const choices = input.options.map((option) => option.toLowerCase());
  if (choices.length < 2 || choices.length > 6) errors.options = 'Enter two to six actions, one per line.';
  else if (new Set(choices).size !== choices.length)
    errors.options = 'Give each choice a different action. Two lines contain the same choice.';
  else if (input.options.some((s) => s.length > 100))
    errors.options = 'Keep each choice to 100 characters or fewer.';
  else if (choices.some((s) => s === 'skip' || s === 'unsure'))
    errors.options = 'Remove “Skip” and “Unsure” from your choices. The player already has those options.';
  if (
    input.criteria.some((option) => !input.options.includes(option)) ||
    new Set(input.criteria).size !== input.criteria.length
  )
    errors.criterion = 'Use each accepted choice once and match its wording to a choice above.';
  if (input.startMs >= input.cutMs) errors.start = 'Start the approach before the reveal begins.';
  if (input.endMs <= input.cutMs) errors.end = 'End the reveal after the decision point.';
  else if (input.endMs - input.startMs > 90000)
    errors.end = 'Keep the approach and reveal within 90 seconds total.';
  if (input.teamReviewId && input.mapId && !input.reviewB)
    errors.reviewB = 'Choose the second camera grant for this shared decision.';
  if (input.reviewB && (!input.teamReviewId || !input.mapId || input.reviewB === input.teamReviewId))
    errors.reviewB = 'Select a different second grant for a paired team review, or clear this selection.';
  return errors;
}
