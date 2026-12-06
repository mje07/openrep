export type Color = 'white' | 'black';
export type Brush = 'green' | 'red' | 'yellow' | 'blue';

export interface Arrow {
	orig: string;
	dest?: string;
	brush: Brush;
}

export interface LineMove {
	san: string;
	uci: string;
	color: Color;
	/** FEN after this move */
	fen: string;
	comment?: string;
	arrows?: Arrow[];
	circles?: Arrow[];
	/** Opening name reached by this move (ECO + name), when it changes */
	opening?: string;
	/** Intentional error (usually the opponent's), shown as a blunder badge */
	mistake?: boolean;
	/** Maia estimate of how often club players play this move, by rating ("1100": 0.24) */
	humanFreq?: Record<string, number>;
	/** Studies only: stop before the NEXT move and ask the learner to find it */
	pause?: string;
}

export type LineKind = 'main' | 'alternative' | 'trap' | 'mistake';

export type QuizType = 'find-move' | 'punish' | 'choice';

export interface QuizOption {
	text: string;
	correct: boolean;
	why: string;
}

export interface Quiz {
	/** unique within the course */
	id: string;
	type: QuizType;
	prompt: string;
	/** position the learner sees */
	fen: string;
	/** the move that led to `fen`, highlighted on the board */
	lastMove?: string;
	orientation: Color;
	/** find-move / punish: moves to play, learner's first; opponent replies auto-play */
	solution: LineMove[];
	/** find-move: other SANs accepted for the first move */
	accept: string[];
	/** feedback for specific wrong first moves (SAN -> text) */
	wrong: Record<string, string>;
	/** choice */
	options: QuizOption[];
	explanation: string;
	arrows: Arrow[];
	circles: Arrow[];
}

export interface StudySegment {
	title: string;
	/** model games: "Morphy – Duke of Brunswick, Paris 1858" */
	caption: string | null;
	/** model = a historical game narrated as played (not engine-checked) */
	kind: 'lesson' | 'model';
	startFen: string;
	intro: { text: string; arrows: Arrow[]; circles: Arrow[] } | null;
	moves: LineMove[];
}

export interface Study {
	title: string;
	segments: StudySegment[];
	/** estimated length at normal speed */
	minutes: number;
}

export interface Variation {
	id: string;
	title: string;
	summary: string | null;
	kind: LineKind;
	startFen: string;
	intro: { text: string; arrows: Arrow[]; circles: Arrow[] } | null;
	moves: LineMove[];
	userMoves: number;
}

export interface Chapter {
	id: string;
	index: number;
	title: string;
	summary: string;
	/** whose moves the learner plays in this chapter (mixed courses have both) */
	side: Color;
	variations: Variation[];
	study: Study | null;
	quizzes: Quiz[];
}

export interface Video {
	id: string;
	title: string;
	start?: number;
}

export interface Source {
	title: string;
	url: string;
	license: string;
}

export interface CourseMeta {
	slug: string;
	title: string;
	side: Color;
	level: 'beginner' | 'intermediate' | 'advanced';
	/** recommended rating band */
	elo: [number, number];
	/** chapters for both colours (side is then just the default) */
	mixed?: boolean;
	/** which first move it answers (Black courses) or plays (White courses) */
	against?: 'e4' | 'd4';
	style?: 'solid' | 'sharp';
	eco: string;
	order?: number;
	accent: string;
	tagline: string;
	description: string;
	videos: Video[];
	sources: Source[];
}

export interface Course extends CourseMeta {
	chapters: Chapter[];
}

export interface CourseSummary extends CourseMeta {
	chapterCount: number;
	variationCount: number;
	moveCount: number;
	quizCount: number;
	studyMinutes: number;
	previewFen: string;
	variationIds: string[];
	/** every quiz id, in chapter order */
	quizIds: string[];
	/** chapter ids that have a study */
	studyIds: string[];
}

/** Reference to one line, used for queues (review, shuffle). */
export interface LineRef {
	course: string;
	variation: string;
}
