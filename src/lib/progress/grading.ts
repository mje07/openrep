/** Turn drill performance into an FSRS grade: 1 Again, 2 Hard, 3 Good, 4 Easy. */
export function gradeDrill(opts: { mistakes: number; revealed: boolean; userMoves: number; ms: number; reps: number }): 1 | 2 | 3 | 4 {
	const { mistakes, revealed, userMoves, ms, reps } = opts;
	if (revealed || mistakes >= 3) return 1;
	if (mistakes > 0) return 2;
	const perMove = ms / Math.max(1, userMoves);
	if (reps > 0 && perMove < 2500) return 4;
	return 3;
}

/** Quiz grade: solved first try = Good (Easy if quick), one miss = Hard, revealed or 2+ misses = Again. */
export function gradeQuiz(r: { mistakes: number; revealed: boolean; ms: number }): number {
	if (r.revealed || r.mistakes >= 2) return 1;
	if (r.mistakes === 1) return 2;
	return r.ms < 6000 ? 4 : 3;
}
