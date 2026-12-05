import type { Arrow, LineMove, Study } from '#lib/types';
import { moveNumber, uciToSquares } from '#lib/chess/util';

export interface Step {
	seg: number;
	/** 0 = segment start position */
	ply: number;
	fen: string;
	lastMove?: [string, string];
	text: string;
	/** "12.Bxe6" */
	label?: string;
	arrows: Arrow[];
	mistake?: boolean;
	/** stop after this step and ask the learner to find `nextMove` */
	pause?: string;
	nextMove?: LineMove;
}

/** Flatten a study into one playable list of steps. */
export function buildTimeline(study: Study): Step[] {
	const steps: Step[] = [];
	study.segments.forEach((seg, s) => {
		const intro = seg.intro as (Study['segments'][number]['intro'] & { pause?: string | null }) | null;
		steps.push({
			seg: s,
			ply: 0,
			fen: seg.startFen,
			text: intro?.text ?? '',
			arrows: [...(intro?.arrows ?? []), ...(intro?.circles ?? [])],
			pause: intro?.pause ?? undefined,
			nextMove: intro?.pause ? seg.moves[0] : undefined
		});
		seg.moves.forEach((m, i) => {
			steps.push({
				seg: s,
				ply: i + 1,
				fen: m.fen,
				lastMove: uciToSquares(m.uci),
				text: m.comment ?? '',
				label: `${moveNumber(seg.startFen, i)}${m.san}`,
				arrows: [...(m.arrows ?? []), ...(m.circles ?? [])],
				mistake: m.mistake,
				pause: m.pause && seg.moves[i + 1] ? m.pause : undefined,
				nextMove: m.pause ? seg.moves[i + 1] : undefined
			});
		});
	});
	return steps;
}

/** Index of the first step of each segment (for the scrubber markers and chapter list). */
export function segmentStarts(steps: Step[]): number[] {
	return steps.flatMap((st, i) => (st.ply === 0 ? [i] : []));
}
