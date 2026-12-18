export function resolveAdminGymSelection({admin,platformAdmin,gymId,gyms}) {
 if (!admin || platformAdmin || gymId || !Array.isArray(gyms) || gyms.length !== 1) return gymId;
 return gyms[0]?.id || "";
}
