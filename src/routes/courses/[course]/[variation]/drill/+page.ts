import { error } from '@sveltejs/kit';
import { courses, loadCourse, findVariation } from '#lib/content';

export const entries = () => courses.flatMap((c) => c.variationIds.map((v) => ({ course: c.slug, variation: v })));

export async function load({ params }) {
	const course = await loadCourse(params.course);
	if (!course || !findVariation(course, params.variation)) error(404, 'Line not found');
	return { course, variationId: params.variation };
}
