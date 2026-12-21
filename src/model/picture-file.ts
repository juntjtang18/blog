// One picture a writer uploads, and its rules (D2 §4): its name, its type (from the name's ending) and its size.
const NAME = /^[a-z0-9][a-z0-9._-]*\.(png|jpe?g|gif|webp|svg)$/i;
const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

export const MAX_PICTURE_BYTES = 10 * 1024 * 1024;
const NAME_LONGEST = 191;

export class PictureFile {
  constructor(
    readonly file: string,
    readonly body: Buffer,
  ) {}

  // A name posts can use: letters, digits, dots, dashes and underscores, ending in .png, .jpg, .gif, .webp or .svg.
  static isName(file: unknown): file is string {
    return typeof file === 'string' && file.length <= NAME_LONGEST && NAME.test(file);
  }

  // The content type its name says, or null when it is no picture name.
  static typeOf(file: string): string | null {
    return PictureFile.isName(file) ? TYPES[file.slice(file.lastIndexOf('.') + 1).toLowerCase()]! : null;
  }

  get type(): string {
    return PictureFile.typeOf(this.file) ?? 'application/octet-stream';
  }

  problems(): string[] {
    const found: string[] = [];
    if (!PictureFile.isName(this.file)) found.push("A picture's name takes letters, digits, dots, dashes and underscores, and ends in .png, .jpg, .gif, .webp or .svg.");
    if (this.body.length === 0) found.push('The picture is empty.');
    if (this.body.length > MAX_PICTURE_BYTES) found.push('A picture is at most 10 MB.');
    return found;
  }
}
