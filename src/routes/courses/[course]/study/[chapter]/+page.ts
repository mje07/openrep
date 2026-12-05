import { error } from '@sveltejs/kit';
import { courses, loadCourse } from '#lib/content';

export async function entries() {
	const out: { course: string; chapter: string }[] = [];
	for (const c of courses) for (const chapter of c.studyIds ?? []) out.push({ course: c.slug, chapter });
	return out;
}

export async function load({ params }) {
	const course = await loadCourse(params.course);
	const chapter = course?.chapters.find((c) => c.id === params.chapter);
	if (!course || !chapter?.study) error(404, 'Study not found');
	return { course, chapterId: chapter.id };
}
