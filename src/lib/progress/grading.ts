/** Turn drill performance into an FSRS grade: 1 Again, 2 Hard, 3 Good, 4 Easy. */
export function gradeDrill(opts: { mistakes: number; revealed: boolean; userMoves: number; ms: number; reps: number }): 1 | 2 | 3 | 4 {
	const { mistakes, revealed, userMoves, ms, reps } = opts;
	if (revealed || mistakes >= 3) return 1;
	if (mistakes > 0) return 2;
	const perMove = ms / Math.max(1, userMoves);
	if (reps > 0 && perMove < 2500) return 4;
	return 3;
}
