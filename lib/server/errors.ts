/** A problem the person can fix. Its message is shown to them as written. */
export class UserError extends Error {
  constructor(
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "UserError";
  }
}
