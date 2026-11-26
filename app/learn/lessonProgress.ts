// A finished lesson is remembered in this browser only. Nothing goes to a server.

const key = (lessonId: string) => `learn:${lessonId}:done`;

export function markLessonDone(lessonId: string): void {
  try {
    localStorage.setItem(key(lessonId), '1');
  } catch {
    // Storage is blocked: the lesson still works, /learn just won't show it as done.
  }
}

export function isLessonDone(lessonId: string): boolean {
  try {
    return localStorage.getItem(key(lessonId)) !== null;
  } catch {
    return false;
  }
}
