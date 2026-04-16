export interface MinistryUser {
  id: string;
  name: string;
  phone: string;
  role: 'admin' | 'user';
}

const STORAGE_KEY = 'currentMinistryUser';

export function getMinistryUser(): MinistryUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setMinistryUser(user: MinistryUser): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
}

export function clearMinistryUser(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function generateUserId(): string {
  return Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
}

export function isAdmin(): boolean {
  const user = getMinistryUser();
  return user?.role === 'admin';
}
