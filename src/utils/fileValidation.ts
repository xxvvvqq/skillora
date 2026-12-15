const PROFILE_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const PROFILE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export function isValidProfileImage(file: File): boolean {
  return (
    PROFILE_IMAGE_TYPES.has(file.type) &&
    file.size > 0 &&
    file.size <= PROFILE_IMAGE_MAX_BYTES
  );
}
