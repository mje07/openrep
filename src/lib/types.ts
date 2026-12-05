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
}

export interface Variation {
	id: string;
	title: string;
	summary: string | null;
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
	variations: Variation[];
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
	previewFen: string;
	variationIds: string[];
}

/** Reference to one line, used for queues (review, shuffle). */
export interface LineRef {
	course: string;
	variation: string;
}
