type Reply = { dialogId: string; revision: number; token: string };
export type ReviewState<T extends Reply> = { status: "pending" } | { status: "ready"; review: T } | { status: "failed"; error: unknown };

/** One instance per dialog. Refresh immediately on changes, before awaiting transport. */
export class DeliveryReviewRequests<T extends Reply = Reply> {
  private revision = 0;
  private closed = false;

  constructor(readonly dialogId: string, private readonly publish: (state: ReviewState<T>) => void) {}

  async refresh(request: (dialogId: string, revision: number) => Promise<T>) {
    if (this.closed) return;
    const revision = ++this.revision;
    this.publish({ status: "pending" });
    let review: T;
    try {
      review = await request(this.dialogId, revision);
      if (review.dialogId !== this.dialogId || review.revision !== revision) {
        throw new Error("Unexpected delivery review response.");
      }
    } catch (error) {
      if (revision === this.revision) this.publish({ status: "failed", error });
      return;
    }
    if (revision === this.revision) this.publish({ status: "ready", review });
  }

  close() {
    this.closed = true;
    this.revision++;
  }
}
