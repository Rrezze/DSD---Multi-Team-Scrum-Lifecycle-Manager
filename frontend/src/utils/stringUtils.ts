export function formatLabel(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return ""
  } else {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  };
}