import { error } from '@sveltejs/kit';
import { courses, loadCourse } from '#lib/content';

export async function entries() {
	const out: { course: string; chapter: string }[] = [];
	for (const c of courses) {
		const course = await loadCourse(c.slug);
		for (const ch of course?.chapters ?? []) if (ch.quizzes.length) out.push({ course: c.slug, chapter: ch.id });
	}
	return out;
}

export async function load({ params }) {
	const course = await loadCourse(params.course);
	const chapter = course?.chapters.find((c) => c.id === params.chapter);
	if (!course || !chapter || !chapter.quizzes.length) error(404, 'Quiz not found');
	return { course, chapterId: chapter.id };
}
