/** Engine strength presets shared by Practice and Spar (Stockfish Skill Level + think time). */
export const LEVELS = [
	{ skill: 0, time: 80, label: 'Beginner' },
	{ skill: 3, time: 120, label: 'Casual' },
	{ skill: 6, time: 200, label: 'Club' },
	{ skill: 10, time: 300, label: 'Strong club' },
	{ skill: 15, time: 500, label: 'Expert' },
	{ skill: 20, time: 900, label: 'Maximum' }
] as const;
