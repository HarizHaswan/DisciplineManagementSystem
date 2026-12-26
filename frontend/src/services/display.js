const severity = { Major: 'Berat', Medium: 'Sederhana', Minor: 'Ringan' };
export const severityLabel = value => severity[value] ?? value;

