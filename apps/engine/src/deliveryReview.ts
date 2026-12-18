import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { ExportSettings, Project } from "@ve/schema";
import { planSubtitleOutput, requireReviewedOutput, type SubtitleOutputChoices } from "@ve/timeline-core";
import type { ProjectSession } from "./session.js";

// Keep frame rate and burn-in in one place alongside quality and resolution.
type Draft = Omit<SubtitleOutputChoices, "frameRate" | "burnCaptions"> & { settings: ExportSettings };
type Review = {
  token: string;
  version: number;
  project: Project;
  draft: Draft;
  plan: ReturnType<typeof planSubtitleOutput>;
};

export class ReviewExpired extends Error {
  constructor() { super("Delivery review expired."); }
}

/** One active dialog per guard. No routes, jobs or files. */
export class DeliveryReview {
  private activeId: string = randomUUID();
  private pending?: Review;
  private latestRevision = 0;
  private closed = false;

  constructor(private readonly session: Pick<ProjectSession, "open" | "version">) {}

  get dialogId() { return this.activeId; }

  /** Called by the owner on reopen, even if the previous close is still in flight. */
  reopen() {
    this.pending = undefined;
    this.latestRevision = 0;
    this.closed = false;
    this.activeId = randomUUID();
    return this.activeId;
  }

  close(dialogId: string) {
    if (dialogId !== this.dialogId) return;
    this.closed = true;
    this.pending = undefined;
  }

  review(dialogId: string, revision: number, choices: Draft) {
    // Check ordering before touching pending, even if the late draft is invalid.
    if (this.closed || dialogId !== this.dialogId || !Number.isSafeInteger(revision) || revision <= this.latestRevision) {
      throw new ReviewExpired();
    }
    this.latestRevision = revision;
    this.pending = undefined;
    const project = this.session.open?.project;
    if (!project) throw new Error("No project is open.");
    const draft = structuredClone(choices);
    const { settings, ...outputs } = draft;
    const plan = planSubtitleOutput(project, {
      ...outputs, frameRate: settings.frameRate, burnCaptions: settings.burnCaptions,
    });
    const token = randomUUID();
    this.pending = { token, version: this.session.version, project, draft, plan };
    return { dialogId, revision, token, plan: structuredClone(plan) };
  }

  isCurrent(token: string, choices: Draft) {
    const review = this.pending;
    if (!review || review.token !== token) return false;
    // Regular commands replace the project without advancing session.version.
    if (review.version !== this.session.version || review.project !== this.session.open?.project ||
        !isDeepStrictEqual(review.draft, choices)) {
      this.pending = undefined;
      return false;
    }
    return true;
  }

  consume(token: string, choices: Draft, action: "start" | "accept-warnings") {
    const review = this.pending;
    if (!review || !this.isCurrent(token, choices)) throw new ReviewExpired();
    this.pending = undefined;
    const acceptWarnings = action === "accept-warnings";
    requireReviewedOutput(review.plan, { acceptWarnings });
    return { project: review.project, draft: review.draft, plan: review.plan, acceptWarnings };
  }
}
