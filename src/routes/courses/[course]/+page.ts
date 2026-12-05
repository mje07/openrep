import { error } from '@sveltejs/kit';
import { courses, loadCourse } from '#lib/content';

export const entries = () => courses.map((c) => ({ course: c.slug }));

export async function load({ params }) {
	const course = await loadCourse(params.course);
	if (!course) error(404, 'Course not found');
	return { course };
}
