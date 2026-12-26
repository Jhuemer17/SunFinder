export const plural = (n: number, form: 'nominativ' | 'dativ' = 'nominativ') => (n === 1 ? 'Ort' : form === 'dativ' ? 'Orten' : 'Orte');
