// The Chessly-style chapter flow: Study -> Learn the lines -> Quiz -> Drill.
import { href } from '#lib/paths';
import type { Chapter, Course } from '#lib/types';
import { getLine, getQuiz, lineStatus, studyDone } from './store.svelte';

export type StepKind = 'study' | 'learn' | 'quiz' | 'drill';

export interface FlowStep {
	kind: StepKind;
	label: string;
	detail: string;
	done: boolean;
	href: string;
}

export function chapterSteps(course: Course, ch: Chapter): FlowStep[] {
	const steps: FlowStep[] = [];
	const ref = (id: string) => ({ course: course.slug, variation: id });
	if (ch.study) {
		steps.push({
			kind: 'study',
			label: 'Study',
			detail: `${ch.study.minutes} min`,
			done: studyDone(course.slug, ch.id),
			href: href(`/courses/${course.slug}/study/${ch.id}`)
		});
	}
	if (ch.variations.length) {
		const unlearned = ch.variations.find((v) => lineStatus(ref(v.id)) === 'new');
		const learned = ch.variations.length - ch.variations.filter((v) => lineStatus(ref(v.id)) === 'new').length;
		steps.push({
			kind: 'learn',
			label: 'Learn',
			detail: `${learned}/${ch.variations.length} lines`,
			done: !unlearned,
			href: href(`/courses/${course.slug}/${(unlearned ?? ch.variations[0]).id}/learn`)
		});
	}
	if (ch.quizzes.length) {
		const attempted = ch.quizzes.filter((q) => getQuiz({ course: course.slug, quiz: q.id })).length;
		steps.push({
			kind: 'quiz',
			label: 'Quiz',
			detail: `${attempted}/${ch.quizzes.length}`,
			done: attempted === ch.quizzes.length,
			href: href(`/courses/${course.slug}/quiz/${ch.id}`)
		});
	}
	if (ch.variations.length) {
		const undrilled = ch.variations.find((v) => !getLine(ref(v.id))?.card);
		const drilled = ch.variations.filter((v) => getLine(ref(v.id))?.card).length;
		steps.push({
			kind: 'drill',
			label: 'Drill',
			detail: `${drilled}/${ch.variations.length} lines`,
			done: !undrilled,
			href: href(`/courses/${course.slug}/${(undrilled ?? ch.variations[0]).id}/drill`)
		});
	}
	return steps;
}

/** The first unfinished step in the course, in chapter order. */
export function nextStep(course: Course): { chapter: Chapter; step: FlowStep } | undefined {
	for (const ch of course.chapters) {
		const s = chapterSteps(course, ch).find((x) => !x.done);
		if (s) return { chapter: ch, step: s };
	}
	return undefined;
}

export const STEP_VERB: Record<StepKind, string> = { study: 'Watch the study', learn: 'Learn the lines', quiz: 'Take the quiz', drill: 'Drill from memory' };
