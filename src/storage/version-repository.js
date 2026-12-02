const storageKey = 'manuscript-note.versions.v1';

export const versionRepository = {
  storageKey,
  read() {
    const versions = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (!Array.isArray(versions)) throw new Error('Invalid version history');
    return versions;
  },
  write(versions) {
    if (versions.length) localStorage.setItem(storageKey, JSON.stringify(versions));
    else localStorage.removeItem(storageKey);
  },
};
