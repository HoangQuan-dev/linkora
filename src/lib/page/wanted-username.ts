const KEY = 'linkora-wanted-username';

/** The name typed on the home page, kept until the new account chooses its address. */
export function rememberWantedUsername(name: string) {
  try {
    localStorage.setItem(KEY, name.trim());
  } catch {
    // Only a convenience
  }
}

export function readWantedUsername(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}
