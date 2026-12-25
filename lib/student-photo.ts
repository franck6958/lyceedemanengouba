/**
 * Set to true to try the site out: students without an identity photo are then
 * shown with one of the two in public/test. Nothing is stored for any student,
 * and it must stay false on the site the school really uses.
 */
export const TEST_PHOTOS: boolean = false;

type Gender = string | null;

export const isTestPhoto = (gender: Gender, version: number | null) =>
  TEST_PHOTOS && version === null && (gender === "F" || gender === "M");

/**
 * Address of a student's photo, or null without one. The real one answers only
 * those who may see the student's school card (canViewStudentPhoto).
 */
export function studentPhotoUrl(student: {
  id: string;
  gender: Gender;
  /** Changes with every new photo; null without one. */
  photoVersion: number | null;
}): string | null {
  if (student.photoVersion !== null) {
    return `/api/student-photo/${student.id}?v=${student.photoVersion}`;
  }
  if (!isTestPhoto(student.gender, null)) return null;
  return `/test/eleve-${student.gender === "F" ? "fille" : "garcon"}.jpg`;
}
