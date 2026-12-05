import indexData from '#lib/generated/index.json';
import type { Course, CourseSummary, Variation, Chapter, Quiz } from './types';

export const courses = indexData as unknown as CourseSummary[];

const loaders = import.meta.glob<{ default: Course }>('./generated/courses/*.json');
const cache = new Map<string, Course>();

export function courseSummary(slug: string): CourseSummary | undefined {
	return courses.find((c) => c.slug === slug);
}

export async function loadCourse(slug: string): Promise<Course | undefined> {
	if (cache.has(slug)) return cache.get(slug);
	const loader = loaders[`./generated/courses/${slug}.json`];
	if (!loader) return undefined;
	const course = (await loader()).default;
	cache.set(slug, course);
	return course;
}

export function findVariation(course: Course, id: string): { chapter: Chapter; variation: Variation; flatIndex: number } | undefined {
	let i = 0;
	for (const chapter of course.chapters) {
		for (const variation of chapter.variations) {
			if (variation.id === id) return { chapter, variation, flatIndex: i };
			i++;
		}
	}
	return undefined;
}

export function findQuiz(course: Course, id: string): { chapter: Chapter; quiz: Quiz } | undefined {
	for (const chapter of course.chapters) {
		const quiz = chapter.quizzes.find((q) => q.id === id);
		if (quiz) return { chapter, quiz };
	}
	return undefined;
}

export function allVariations(course: Course): Variation[] {
	return course.chapters.flatMap((c) => c.variations);
}

export const lineKey = (course: string, variation: string) => `${course}/${variation}`;
